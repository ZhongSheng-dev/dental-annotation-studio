from typing import Literal
from pydantic import BaseModel, ConfigDict

View = Literal["upper", "lower", "front", "left", "right", "unknown"]
Split = Literal["train", "val", "test", "unassigned"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Edit(Input):
    reviewer_id: str | None = None
    expected_version: int | None = None

    def changes(self):
        return self.model_dump(exclude_unset=True, exclude={"reviewer_id", "expected_version"})


def valid_box(coords, width, height):
    x, y, r, b = coords
    return None not in coords and 0 <= x < r <= width and 0 <= y < b <= height
