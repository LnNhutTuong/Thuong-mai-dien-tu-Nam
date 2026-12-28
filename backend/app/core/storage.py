"""Kho file ảnh chuẩn S3 (mặc định là MinIO). Thư viện minio chạy đồng bộ nên gọi qua thread riêng."""
import asyncio
import io
import logging
from functools import lru_cache

import urllib3
from minio import Minio
from minio.error import MinioException, S3Error

from app.core.config import settings
from app.core.errors import NotFoundError, ServiceUnavailableError

logger = logging.getLogger(__name__)


class ObjectStorage:
    def __init__(self, client: Minio, bucket: str):
        self._client = client
        self._bucket = bucket
        self._bucket_ready = False

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        await self._run(self._put, key, data, content_type)

    async def get(self, key: str) -> bytes:
        return await self._run(self._get, key)

    async def remove(self, key: str) -> None:
        await self._run(self._client.remove_object, self._bucket, key)

    def _put(self, key: str, data: bytes, content_type: str) -> None:
        self._ensure_bucket()
        self._client.put_object(
            bucket_name=self._bucket, object_name=key, data=io.BytesIO(data),
            length=len(data), content_type=content_type,
        )

    def _get(self, key: str) -> bytes:
        response = self._client.get_object(bucket_name=self._bucket, object_name=key)
        try:
            return response.read()
        finally:
            response.close()
            response.release_conn()

    def _ensure_bucket(self) -> None:
        """Tạo bucket ở lần lưu đầu tiên, để MinIO chưa chạy cũng không làm sập cả backend."""
        if self._bucket_ready:
            return
        if not self._client.bucket_exists(bucket_name=self._bucket):
            try:
                self._client.make_bucket(bucket_name=self._bucket)
            except S3Error as e:
                if e.code != "BucketAlreadyOwnedByYou":  # hai request cùng tạo lần đầu
                    raise
        self._bucket_ready = True

    async def _run(self, fn, *args):
        try:
            return await asyncio.to_thread(fn, *args)
        except S3Error as e:
            if e.code == "NoSuchKey":
                raise NotFoundError("Không tìm thấy file ảnh trong kho")
            if e.code == "NoSuchBucket":
                self._bucket_ready = False
            logger.exception("MinIO trả lỗi")
        except (MinioException, urllib3.exceptions.HTTPError, OSError):
            logger.exception("Không gọi được MinIO")
        raise ServiceUnavailableError("Kho ảnh (MinIO) chưa sẵn sàng, vui lòng thử lại sau")


@lru_cache
def get_storage() -> ObjectStorage:
    client = Minio(
        endpoint=settings.s3_endpoint,
        access_key=settings.s3_access_key or settings.minio_root_user,
        secret_key=settings.s3_secret_key or settings.minio_root_password,
        region=settings.s3_region or None,
        secure=settings.s3_secure,
        # Chờ ngắn: MinIO tắt thì báo lỗi ngay, không treo request
        http_client=urllib3.PoolManager(
            timeout=urllib3.Timeout(connect=3, read=10),
            retries=urllib3.Retry(total=1, backoff_factor=0.2),
        ),
    )
    return ObjectStorage(client, settings.s3_bucket)
