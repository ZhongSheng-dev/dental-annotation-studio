from uuid import uuid4
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def new_id():
    return uuid4().hex


class Base(DeclarativeBase):
    id: Mapped[str] = mapped_column(primary_key=True, default=new_id)
