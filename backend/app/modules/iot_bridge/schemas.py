from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


# ---------------- Live ticker (T05.3) ----------------
class TickerMetric(BaseModel):
    label: str
    unit: str
    value: float | None = None  # None = chưa có số liệu (KHÔNG bịa số)
    ts: datetime | None = None


class LiveTickerOut(BaseModel):
    """Dải chỉ số vi khí hậu nhà nấm.

    status: live = vừa đọc ThingsBoard | cached = lấy từ cache 30-60s |
            stale = ThingsBoard lỗi, dùng số liệu tốt gần nhất | unavailable = chưa có số liệu.
    """

    status: Literal["live", "cached", "stale", "unavailable"]
    updated_at: datetime | None = None
    message: str | None = None
    temperature: TickerMetric
    humidity: TickerMetric
    co2: TickerMetric
    hepa_pressure: TickerMetric
    ai_clean_mold: TickerMetric


# ---------------- Batch summary (T05.4) ----------------
class SeriesPoint(BaseModel):
    ts: datetime
    value: float


class MetricSeries(BaseModel):
    key: str
    label: str
    unit: str
    min: float | None = None
    max: float | None = None
    avg: float | None = None
    points: list[SeriesPoint] = Field(default_factory=list)


class StageSummary(BaseModel):
    stage: str
    label: str
    status: Literal["completed", "in_progress", "not_started", "unavailable"]
    final: bool = False  # True = chặng đã kết thúc, dữ liệu đã chốt (snapshot bất biến)
    window_start: datetime | None = None
    window_end: datetime | None = None
    target_celsius: float | None = None
    minutes_at_target: int | None = None
    series: list[MetricSeries] = Field(default_factory=list)
    sha256: str | None = None
    verified: bool | None = None  # chỉ có ý nghĩa với snapshot: băm lại khớp giá trị đã lưu
    source: Literal["snapshot", "thingsboard"] | None = None
    message: str | None = None


class BatchIotSummaryOut(BaseModel):
    batch_code: str
    generated_at: datetime
    complete: bool  # cả 4 chặng đều có dữ liệu đã chốt
    sha256: str | None = None  # băm tổng hợp các chặng đã có sha256
    trace_url: str
    stages: list[StageSummary]
