from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator

class LoginRequest(BaseModel):
    username: str
    password: str

class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=100, max_length=4096)

class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=64)
    password: str = Field(min_length=6, max_length=72)
    real_name: str = Field(min_length=1, max_length=64)

class UserCreate(RegisterRequest):
    role: str = Field(pattern="^(admin|doctor|user|operator)$")
    phone: str = Field(default="", max_length=32)

class UserUpdate(BaseModel):
    real_name: str = Field(min_length=1, max_length=64)
    role: str = Field(pattern="^(admin|doctor|user|operator)$")
    phone: str = Field(default="", max_length=32)
    status: int = Field(ge=0, le=1)

class ReviewDecision(BaseModel):
    comment: str = Field(default="", max_length=2000)

class FoodMedicinalReviewUpdate(BaseModel):
    decision: Literal["in_review", "approved", "rejected"] = "in_review"
    official_title: str = Field(default="", max_length=255)
    official_entry_id: Optional[int] = Field(default=None, gt=0)
    official_url: str = Field(default="", max_length=1000)
    pharmacopoeia_version: str = Field(default="", max_length=255)
    origin: str = Field(default="", max_length=4000)
    medicinal_part: str = Field(default="", max_length=2000)
    material_form: str = Field(default="", max_length=2000)
    food_scope_confirmation: str = Field(default="", max_length=4000)
    review_comment: str = Field(default="", max_length=4000)

class TownBuiltinKnowledgeReviewUpdate(BaseModel):
    decision: Literal["in_review", "approved", "rejected"]
    candidate_version: int = Field(ge=1)
    candidate_sha256: str = Field(pattern="^[0-9a-f]{64}$")
    evidence_refs: list[dict] = Field(min_length=1, max_length=20)
    confirmed_claim_ids: list[str] = Field(default_factory=list, max_length=20)
    review_comment: str = Field(min_length=2, max_length=4000)
    expected_review_version: int = Field(ge=0)

class ConsultationCreate(BaseModel):
    chief_complaint: str = Field(min_length=2, max_length=500)

class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)

class KnowledgeCreate(BaseModel):
    item_type: str
    title: str
    summary: str = ""
    content: str
    source: str

class CompatibilityCheck(BaseModel):
    herbs: list[str]
    pregnant: bool = False
    allergies: list[str] = []
    medications: list[str] = []

class ConstitutionAnswers(BaseModel):
    answers: dict[str, int]

class PulseInput(BaseModel):
    rate: int = Field(ge=30, le=220)
    position: str
    rhythm: str
    strength: str

class PpgInput(BaseModel):
    samples: list[float] = Field(min_length=20, max_length=20000)
    sampling_rate: int = Field(ge=10, le=240)

class TongueObservations(BaseModel):
    body_color: str = Field(pattern="^(淡白|淡红|红|绛|青紫|不确定)$")
    body_shape: str = Field(pattern="^(正常|胖大|瘦薄|齿痕|裂纹|不确定)$")
    coating_color: str = Field(pattern="^(白|黄|灰黑|少苔|无苔|不确定)$")
    coating_texture: str = Field(pattern="^(薄|厚|腻|腐|剥落|不确定)$")
    moisture: str = Field(pattern="^(润|滑|燥|不确定)$")
    notes: str = Field(default="", max_length=500)

class TongueReportCreate(BaseModel):
    image_path: str = Field(default="", max_length=255)
    consultation_id: Optional[int] = None
    observations: TongueObservations

class GraphPathQuery(BaseModel):
    source_id: int = Field(gt=0)
    target_id: int = Field(gt=0)
    max_depth: int = Field(default=6, ge=1, le=12)

class GraphNamedPathQuery(BaseModel):
    from_type: str
    from_name: str
    to_type: str
    to_name: str

class TownEntryTicketConsume(BaseModel):
    ticket: str = Field(min_length=16, max_length=200)

class TownTaskProgressUpdate(BaseModel):
    progress: int = Field(ge=0, le=100)

class TownLearningRecordCreate(BaseModel):
    city_id: str = Field(default="nanning", min_length=1, max_length=64)
    npc_name: str = Field(min_length=1, max_length=64)
    knowledge_titles: list[str] = Field(min_length=1, max_length=10)
    sources: list[str] = Field(default_factory=list, max_length=10)

class KnowledgeOutputCandidateCreate(BaseModel):
    city_id: str = Field(default="nanning", min_length=1, max_length=64)
    npc_name: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=2, max_length=255)
    output_text: str = Field(min_length=20, max_length=6000)
    knowledge_ids: list[str] = Field(min_length=1, max_length=10)

class TownNpcChatHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=1000)

class TownNpcChatRequest(BaseModel):
    npc_id: Literal["li-shizhen", "old-herbalist", "seasonal-dietitian", "diet-kitchenkeeper", "clinic-guide", "safety-inspector"]
    message: str = Field(min_length=1, max_length=500)
    history: list[TownNpcChatHistoryItem] = Field(default_factory=list, max_length=6)
    conversation_kind: Literal["visitor", "npc"] = "visitor"
    counterpart_name: str = Field(default="", max_length=64)
    message_type: Literal["start", "continue", "leave"] = "continue"

class TownModelSwitchRequest(BaseModel):
    reason: str = Field(min_length=1, max_length=80, pattern=r".*\S.*")
    provider: Literal["tencent-token-plan", "opencode-zen", "tokendance", "zhipu", "deepseek"]
    model: str = Field(min_length=1, max_length=128, pattern=r"^[a-z0-9][a-z0-9./_-]*$")

class TownModelCredentialInput(BaseModel):
    provider: Literal["tencent-token-plan", "opencode-zen", "tokendance", "zhipu", "deepseek"]
    model: str = Field(min_length=1, max_length=128, pattern=r"^[a-z0-9][a-z0-9./_-]*$")
    api_key: str = Field(min_length=8, max_length=512)
    base_url: str | None = Field(default=None, max_length=256)

class TownKnowledgeContextRequest(BaseModel):
    scene_id: str = Field(min_length=1, max_length=64)
    keyword: str = Field(default="", max_length=80)


class TownCityProfileUpsert(BaseModel):
    hometown: str = Field(min_length=1, max_length=64)
    province: str = Field(default="", max_length=64)
    style: str = Field(pattern="^(mountain|water-town|ancient-city|plain|custom)$")
    landmarks: list[str] = Field(default_factory=list, max_length=5)

class TownCityTemplateCreate(BaseModel):
    hometown: str = Field(min_length=1, max_length=64)
    province: str = Field(default="", max_length=64)
    style: str = Field(pattern="^(mountain|water-town|ancient-city|plain|custom)$")
    summary: str = Field(default="", max_length=500)
    landmarks: list[str] = Field(default_factory=list, max_length=5)

class TownCityFactCreate(BaseModel):
    fact_type: str = Field(default="landmark", max_length=32)
    statement: str = Field(min_length=4, max_length=1000)
    source_url: str = Field(min_length=8, max_length=1000)
    source_title: str = Field(default="", max_length=255)

class TownCityReviewDecision(BaseModel):
    decision: Literal["approve", "reject"]
    comment: str = Field(default="", max_length=2000)

class TownCityFactDecision(BaseModel):
    decision: Literal["verify", "reject"]
    comment: str = Field(default="", max_length=2000)

class TownCityAssetGovernanceUpdate(BaseModel):
    rights_status: Literal["unknown", "pending", "approved", "rejected"] = "unknown"
    watermark_status: Literal["unknown", "present", "clear", "removed"] = "unknown"
    fact_check_status: Literal["pending", "verified", "rejected"] = "pending"
    source_refs: list[str] = Field(default_factory=list, max_length=10)
    map_image: str = Field(default="", max_length=255)

class TownCityAssetReviewDecision(BaseModel):
    decision: Literal["approve", "reject"]
    comment: str = Field(default="", max_length=2000)

class TownFoodMemoryCreate(BaseModel):
    hometown: str = Field(min_length=1, max_length=64)
    province: str = Field(default="", max_length=64)
    title: str = Field(min_length=2, max_length=120)
    story: str = Field(default="", max_length=2000)
    ingredients: list[str] = Field(default_factory=list, max_length=20)
    steps: str = Field(default="", max_length=3000)
    season_term: str = Field(default="", max_length=32)
    photo_paths: list[str] = Field(default_factory=list, max_length=3)
    source_note: str = Field(default="", max_length=500)
    share_consent: bool = False

class TownFoodMemoryReviewDecision(BaseModel):
    decision: Literal["approve", "reject"]
    comment: str = Field(default="", max_length=2000)

class TownSeasonalChallengeIntentCreate(BaseModel):
    challenge_id: Literal["autumn-2026"] = "autumn-2026"
    consent: bool
    contact: str = Field(min_length=5, max_length=120)

    @field_validator("contact")
    @classmethod
    def validate_contact(cls, value: str) -> str:
        value = value.strip().lower()
        if "@" in value and "." in value.rsplit("@", 1)[-1]:
            return value
        digits = "".join(character for character in value if character.isdigit())
        if len(digits) == 11 and digits.startswith("1"):
            return digits
        raise ValueError("请填写有效的中国大陆手机号或邮箱")

def ok(data=None, msg="success"):
    return {"code": 200, "msg": msg, "data": data}
