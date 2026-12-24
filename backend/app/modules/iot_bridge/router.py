from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.iot_bridge import service
from app.modules.iot_bridge.cache import JsonCache, get_cache
from app.modules.iot_bridge.schemas import BatchIotSummaryOut, LiveTickerOut
from app.modules.iot_bridge.thingsboard import ThingsBoardClient, get_thingsboard

router = APIRouter(prefix="/iot", tags=["iot-bridge"])


# Public: ticker và hồ sơ IoT của lô phục vụ Storefront/TXNG nên không yêu cầu đăng nhập.
@router.get("/live-ticker", response_model=LiveTickerOut)
async def live_ticker(
    tb: ThingsBoardClient = Depends(get_thingsboard),
    cache: JsonCache = Depends(get_cache),
):
    return await service.get_live_ticker(tb, cache)


@router.get("/batches/{code}/summary", response_model=BatchIotSummaryOut)
async def batch_summary(
    code: str,
    db: AsyncSession = Depends(get_db),
    tb: ThingsBoardClient = Depends(get_thingsboard),
):
    return await service.get_batch_iot_summary(db, tb, code)
