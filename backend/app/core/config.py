from pathlib import Path
from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT.parent / ".env", extra="ignore")
    host: Literal["127.0.0.1"] = "127.0.0.1"
    port: int = 8000
    data_dir: Path = Path("./data")
    segmentanytooth_weight_dir: Path = Path(r"D:\SegmentAnyTooth\weight")
    segmentanytooth_repo_dir: Path = Path(r"D:\SegmentAnyTooth")

    @property
    def storage(self):
        return (ROOT.parent / self.data_dir).resolve()
