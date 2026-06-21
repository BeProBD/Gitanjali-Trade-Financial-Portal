"""MongoDB connection singleton."""
import os
from motor.motor_asyncio import AsyncIOMotorClient

_client: AsyncIOMotorClient | None = None


def get_client() -> AsyncIOMotorClient:
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(os.environ["MONGO_URL"])
    return _client


def get_db():
    return get_client()[os.environ["DB_NAME"]]


# Collection accessors -------------------------------------------------------
def users():        return get_db().users
def branches():     return get_db().branches
def companies():    return get_db().companies
def earnings():     return get_db().earnings
def expenses():     return get_db().expenses
def payables():     return get_db().payables
def receivables():  return get_db().receivables
def documents():    return get_db().documents
def audit_logs():   return get_db().audit_logs
def notifications():return get_db().notifications
def sessions():     return get_db().sessions
def password_reset_tokens(): return get_db().password_reset_tokens
def fx_rates():     return get_db().fx_rates
def correction_requests(): return get_db().correction_requests
def assets():       return get_db().assets
def liabilities():  return get_db().liabilities
