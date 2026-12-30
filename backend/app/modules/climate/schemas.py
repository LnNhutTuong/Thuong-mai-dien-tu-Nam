from datetime import datetime

from pydantic import BaseModel, Field, model_validator


class TargetValues(BaseModel):
    """Ô để trống nghĩa là chặng đó không điều khiển chỉ số này."""

    temp_min: float | None = Field(default=None, ge=0, le=60)
    temp_max: float | None = Field(default=None, ge=0, le=60)
    humidity_min: float | None = Field(default=None, ge=0, le=100)
    humidity_max: float | None = Field(default=None, ge=0, le=100)
    co2_max: float | None = Field(default=None, gt=0, le=10000)
    pressure_min: float | None = Field(default=None, ge=0, le=100)
    pressure_max: float | None = Field(default=None, ge=0, le=100)

    @model_validator(mode="after")
    def check_ranges(self):
        for low, high, label in (
            (self.temp_min, self.temp_max, "Nhiệt độ"),
            (self.humidity_min, self.humidity_max, "Độ ẩm"),
            (self.pressure_min, self.pressure_max, "Áp suất"),
        ):
            if low is not None and high is not None and low > high:
                raise ValueError(f"{label}: mức thấp nhất lớn hơn mức cao nhất")
        if all(v is None for v in self.model_dump().values()):
            raise ValueError("Cần ít nhất một ngưỡng")
        return self


class StageTargetOut(BaseModel):
    stage: str
    stage_label: str
    values: TargetValues
    is_default: bool


class ClimateSyncOut(BaseModel):
    id: int
    stage: str
    stage_label: str
    values: TargetValues
    status: str
    error: str | None
    created_by_name: str
    created_at: datetime


class BatchClimateOut(BaseModel):
    stage: str
    stage_label: str
    target: TargetValues | None
    live: bool  # False = đang giả lập, chưa gửi đi đâu
    syncs: list[ClimateSyncOut]
