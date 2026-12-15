from pathlib import Path
from typing import Literal
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]
LEGACY_WEIGHTS = Path(r"D:\SegmentAnyTooth\weight")


def default_weights() -> Path:
    local = ROOT.parent / "weights"
    if (local / "segmentanytooth_vit_tiny.pt").is_file() or not LEGACY_WEIGHTS.is_dir():
        return local
    return LEGACY_WEIGHTS


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT.parent / ".env", extra="ignore")
    host: Literal["127.0.0.1"] = "127.0.0.1"
    port: int = 8000
    data_dir: Path = Path("./data")
    segmentanytooth_weight_dir: Path = Field(default_factory=default_weights)
    segmentanytooth_repo_dir: Path = Path(r"D:\SegmentAnyTooth")

    @field_validator("segmentanytooth_weight_dir")
    @classmethod
    def resolve_weights(cls, path: Path) -> Path:
        return path if path.is_absolute() else (ROOT.parent / path).resolve()

    @property
    def storage(self):
        return (ROOT.parent / self.data_dir).resolve()
