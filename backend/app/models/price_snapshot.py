from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    DateTime,
    ForeignKey,
    Index,
    func,
)
from sqlalchemy.orm import relationship
from app.database import Base


class PriceSnapshot(Base):
    __tablename__ = "price_snapshots"

    id = Column(Integer, primary_key=True, autoincrement=True)
    cohort_id = Column(Integer, ForeignKey("offer_cohorts.cohort_id", ondelete="CASCADE"), nullable=False)
    filter_id = Column(String(64), nullable=True)
    recorded_at = Column(DateTime(timezone=True), server_default=func.now())
    total_price_pln = Column(Float, nullable=False)
    price_per_night_per_pax = Column(Float, nullable=False)
    currency = Column(String(8), default="PLN")
    source = Column(String(32), default="fly_pl")

    # Relationship
    cohort = relationship("OfferCohort", back_populates="snapshots")

    __table_args__ = (
        Index("idx_snapshot_filter_time", "filter_id", "recorded_at"),
        Index("idx_snapshot_cohort_time", "cohort_id", "recorded_at"),
        Index("idx_price_snapshots_rec_at", "recorded_at"),
    )

    def __repr__(self) -> str:
        return f"<PriceSnapshot {self.id}: {self.total_price_pln:.0f} PLN ({self.price_per_night_per_pax:.0f}/night)>"

