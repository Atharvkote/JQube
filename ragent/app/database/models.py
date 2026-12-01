from sqlalchemy import Column, String, Integer, Float, Text, Boolean, ForeignKey, Index
from sqlalchemy.orm import relationship
from .connection import Base

class WorkflowModel(Base):
    __tablename__ = "workflows"

    workflow_id = Column(String(128), primary_key=True, index=True)
    finding_id = Column(String(128), index=True, nullable=False)
    repository_path = Column(String(1024), nullable=False)
    commit_sha = Column(String(128), nullable=True)
    repository_id = Column(String(128), nullable=True)
    status = Column(String(64), index=True, nullable=False)
    model_provider = Column(String(64), nullable=True)
    
    # Serialized JSON representations of structured state
    request_json = Column(Text, nullable=False)
    vulnerability_analysis_json = Column(Text, nullable=True)
    remediation_plan_json = Column(Text, nullable=True)
    plan_validation_json = Column(Text, nullable=True)
    execution_request_json = Column(Text, nullable=True)
    patch_result_json = Column(Text, nullable=True)
    latest_review_json = Column(Text, nullable=True)
    
    warnings_json = Column(Text, nullable=True)
    errors_json = Column(Text, nullable=True)
    
    created_at = Column(String(64), nullable=False)
    updated_at = Column(String(64), nullable=False)
    completed_at = Column(String(64), nullable=True)

    # Relationships
    stages = relationship("StageModel", back_populates="workflow", cascade="all, delete-orphan")
    patches = relationship("PatchArtifactModel", back_populates="workflow", cascade="all, delete-orphan")
    reviews = relationship("ReviewResultModel", back_populates="workflow", cascade="all, delete-orphan")
    feedbacks = relationship("VerificationFeedbackModel", back_populates="workflow", cascade="all, delete-orphan")
    audit_events = relationship("AuditEventModel", back_populates="workflow", cascade="all, delete-orphan")


class StageModel(Base):
    __tablename__ = "workflow_stages"

    id = Column(Integer, primary_key=True, autoincrement=True)
    workflow_id = Column(String(128), ForeignKey("workflows.workflow_id", ondelete="CASCADE"), index=True, nullable=False)
    stage_name = Column(String(64), index=True, nullable=False)
    status = Column(String(32), nullable=False)
    started_at = Column(String(64), nullable=False)
    completed_at = Column(String(64), nullable=True)
    duration_ms = Column(Float, nullable=True)
    retryable = Column(Boolean, default=False)
    warnings_json = Column(Text, nullable=True)
    errors_json = Column(Text, nullable=True)
    output_summary_json = Column(Text, nullable=True)

    workflow = relationship("WorkflowModel", back_populates="stages")


class PatchArtifactModel(Base):
    __tablename__ = "patch_artifacts"

    generation_id = Column(String(128), primary_key=True, index=True)
    workflow_id = Column(String(128), ForeignKey("workflows.workflow_id", ondelete="CASCADE"), index=True, nullable=False)
    execution_id = Column(String(128), nullable=True)
    finding_id = Column(String(128), index=True, nullable=False)
    base_commit_sha = Column(String(128), nullable=True)
    patch_hash = Column(String(128), index=True, nullable=False)
    status = Column(String(64), nullable=False)
    model_provider = Column(String(64), nullable=True)
    patch_json = Column(Text, nullable=False)
    created_at = Column(String(64), nullable=False)

    workflow = relationship("WorkflowModel", back_populates="patches")


class ReviewResultModel(Base):
    __tablename__ = "review_results"

    review_id = Column(String(128), primary_key=True, index=True)
    workflow_id = Column(String(128), ForeignKey("workflows.workflow_id", ondelete="CASCADE"), index=True, nullable=False)
    generation_id = Column(String(128), index=True, nullable=False)
    patch_hash = Column(String(128), index=True, nullable=False)
    review_status = Column(String(64), index=True, nullable=False)
    review_round = Column(Integer, default=1)
    review_json = Column(Text, nullable=False)
    created_at = Column(String(64), nullable=False)

    workflow = relationship("WorkflowModel", back_populates="reviews")


class VerificationFeedbackModel(Base):
    __tablename__ = "verification_feedbacks"

    feedback_id = Column(String(128), primary_key=True, index=True)
    idempotency_key = Column(String(128), unique=True, index=True, nullable=False)
    workflow_id = Column(String(128), ForeignKey("workflows.workflow_id", ondelete="CASCADE"), index=True, nullable=False)
    finding_id = Column(String(128), index=True, nullable=False)
    generation_id = Column(String(128), nullable=True)
    patch_hash = Column(String(128), nullable=True)
    verification_status = Column(String(64), nullable=False)
    feedback_category = Column(String(64), nullable=False)
    feedback_json = Column(Text, nullable=False)
    decision_json = Column(Text, nullable=True)
    created_at = Column(String(64), nullable=False)

    workflow = relationship("WorkflowModel", back_populates="feedbacks")


class AuditEventModel(Base):
    __tablename__ = "audit_events"

    event_id = Column(String(128), primary_key=True, index=True)
    workflow_id = Column(String(128), ForeignKey("workflows.workflow_id", ondelete="CASCADE"), index=True, nullable=False)
    event_type = Column(String(64), index=True, nullable=False)
    details_json = Column(Text, nullable=False)
    created_at = Column(String(64), nullable=False)

    workflow = relationship("WorkflowModel", back_populates="audit_events")
