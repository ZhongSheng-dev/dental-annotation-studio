from typing import Annotated
from fastapi import Depends
from sqlalchemy.orm import Session
from ...core.database import session

DB = Annotated[Session, Depends(session, scope="function")]
