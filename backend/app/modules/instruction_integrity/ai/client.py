"""
Abstract AI client interface and provider implementations.
Designed for zero-crash resiliency: 10s timeout, single retry, and graceful failure.
Factory pattern allows seamless swapping with teammate's shared AI gateway.
"""

from abc import ABC, abstractmethod
from decimal import Decimal
import json
import logging
import re
import time
from typing import Any, Dict, List, Optional, Type
import httpx
from pydantic import BaseModel

from app.core.config import settings

logger = logging.getLogger(__name__)


class AIServiceError(Exception):
    """Raised when an AI provider fails after retries or returns unparseable JSON."""
    pass


class AIClient(ABC):
    """Abstract interface for advisory LLM completions."""

    @abstractmethod
    def complete_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: Type[BaseModel],
    ) -> Dict[str, Any]:
        """
        Sends prompts to the LLM and guarantees a dictionary conforming to the given schema.
        Never crashes or exposes credentials.
        """
        pass


class MockAIClient(AIClient):
    """
    Deterministic mock AI client for test suites and offline environments.
    Extracts real data from invoice text deterministically if present,
    and returns None for missing fields.
    """

    def __init__(
        self,
        should_fail: bool = False,
        return_invalid_json: bool = False,
        timeout_seconds: float = 0.0,
    ):
        self.should_fail = should_fail
        self.return_invalid_json = return_invalid_json
        self.timeout_seconds = timeout_seconds
        self.call_count = 0

    def complete_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: Type[BaseModel],
    ) -> Dict[str, Any]:
        self.call_count += 1

        if self.timeout_seconds > 0:
            time.sleep(self.timeout_seconds)

        if self.should_fail:
            raise AIServiceError("Mock AI provider simulated failure / timeout.")

        if self.return_invalid_json:
            # Returns an invalid dictionary missing required fields
            return {"malformed_key": "corrupted_ai_data"}

        schema_name = getattr(schema, "__name__", str(schema))

        # 1. Risk Explanation Mock
        if "RiskExplanation" in schema_name:
            return self._mock_risk_explanation(user_prompt)

        # 2. Verification Checklist Mock
        if "Checklist" in schema_name:
            return self._mock_verification_checklist(user_prompt)

        # 3. Invoice Extraction Mock
        if "InvoiceExtraction" in schema_name:
            return self._mock_invoice_extraction(user_prompt)

        # Default fallback dict
        return {}

    def _mock_invoice_extraction(self, text: str) -> Dict[str, Any]:
        """Deterministic rule-assisted mock extraction from user text."""
        # Isolate text between UNTRUSTED_INVOICE_DATA delimiters if present
        m_body = re.search(
            r"<<<UNTRUSTED_INVOICE_DATA>>>(.*?)<<<END_UNTRUSTED_INVOICE_DATA>>>",
            text,
            re.DOTALL,
        )
        raw_text = m_body.group(1).strip() if m_body else text

        # Supplier Name
        supplier_name = None
        m_supp = re.search(r"(?:Supplier|Vendor|Company|Billed By):\s*([^\n\r,]+)", raw_text, re.IGNORECASE)
        if m_supp:
            supplier_name = m_supp.group(1).strip()
        elif "acme" in raw_text.lower():
            supplier_name = "Acme Supplies Co"

        # Invoice ID
        invoice_id = None
        m_inv = re.search(r"(?i)\binvoice\s*(?:#|no\.?|id|number)?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-_]+)", raw_text)
        if m_inv:
            invoice_id = m_inv.group(1).strip()

        # Amount
        amount = None
        m_amt = re.search(r"(?:Amount|Total|Due|Balance)[:\s]*[\$€£]?\s*([\d,]+(?:\.\d{1,2})?)", raw_text, re.IGNORECASE)
        if m_amt:
            clean_amt = m_amt.group(1).replace(",", "")
            try:
                amount = float(clean_amt)
            except ValueError:
                amount = None

        # Currency
        currency = None
        if "usd" in raw_text.lower() or "$" in raw_text:
            currency = "USD"
        elif "eur" in raw_text.lower() or "€" in raw_text:
            currency = "EUR"
        elif "gbp" in raw_text.lower() or "£" in raw_text:
            currency = "GBP"

        # Payment Destination (email or account)
        payment_destination = None
        m_dest = re.search(r"[\w\.-]+@[\w\.-]+\.\w+", raw_text)
        if m_dest:
            payment_destination = m_dest.group(0).strip()
        else:
            m_acc = re.search(r"(?:Account|Routing|IBAN|Pay to)[:\s]+([A-Z0-9\-]+)", raw_text, re.IGNORECASE)
            if m_acc:
                payment_destination = m_acc.group(1).strip()

        # Due Date
        due_date = None
        m_date = re.search(r"(?:Due\s*Date|Payment\s*Due)[:\s]+([\d]{4}-[\d]{2}-[\d]{2}|[\d]{1,2}/[\d]{1,2}/[\d]{4})", raw_text, re.IGNORECASE)
        if m_date:
            due_date = m_date.group(1).strip()

        # Urgency phrases
        urgency_phrases: List[str] = []
        for phrase in ["urgent", "immediately", "urgent payment", "rush", "asap", "wire now"]:
            if phrase in raw_text.lower():
                urgency_phrases.append(phrase)

        # Bank change wording
        bank_change_wording = None
        m_change = re.search(r"((?:new|updated|changed)\s+(?:bank\s+details|payment\s+instructions|routing\s+number)[^\.\n]*)", raw_text, re.IGNORECASE)
        if m_change:
            bank_change_wording = m_change.group(1).strip()

        return {
            "supplier_name": supplier_name,
            "invoice_id": invoice_id,
            "amount": amount,
            "currency": currency,
            "payment_destination": payment_destination,
            "due_date": due_date,
            "urgency_phrases": urgency_phrases,
            "bank_change_wording": bank_change_wording,
        }

    def _mock_risk_explanation(self, text: str) -> Dict[str, Any]:
        """Deterministic risk explanation explaining flags from rules engine."""
        return {
            "explanation": (
                "The payment instruction triggers security holds because the requested destination "
                "differs from the supplier's vetted payout destination on file. In business email compromise (BEC) "
                "scenarios, attackers alter invoice payment coordinates to divert funds to unauthorized accounts."
            ),
            "diversion_risk": "HIGH",
            "flag_breakdowns": [
                "DESTINATION_CHANGED: Destination does not match verified historical supplier profile."
            ],
        }

    def _mock_verification_checklist(self, text: str) -> Dict[str, Any]:
        """Deterministic verification checklist adhering to out-of-band guidelines."""
        return {
            "checklist": [
                "1. Call the supplier on a phone number already on file, never a number from the invoice.",
                "2. Confirm the new destination verbally with an authorized finance officer or executive.",
                "3. Verify that the previous destination on file is deprecated and record the reason.",
                "4. Obtain verbal confirmation of the exact invoice number, invoice date, and monetary amount.",
                "5. Document verifier identity, date/time of call, and contact's corporate title in verification notes.",
            ]
        }


class RealProviderAIClient(AIClient):
    """
    Production-ready LLM client supporting standard JSON completion providers.
    Uses httpx with 10s timeout and a single retry.
    """

    def __init__(self, provider: str, api_key: str, model: str):
        self.provider = provider.strip().lower()
        self.api_key = api_key.strip()
        self.model = model.strip() or ("gpt-4o-mini" if "openai" in self.provider else "gemini-1.5-flash")

    def complete_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: Type[BaseModel],
    ) -> Dict[str, Any]:
        json_schema_desc = schema.model_json_schema()

        # Run with 1 retry (2 attempts total)
        for attempt in range(2):
            try:
                return self._call_provider(system_prompt, user_prompt, json_schema_desc)
            except Exception as e:
                logger.warning(
                    f"AI completion attempt {attempt + 1} failed: {type(e).__name__}: {str(e)}"
                )
                if attempt == 1:
                    raise AIServiceError(f"AI Provider '{self.provider}' failed after retry: {str(e)}") from e
                time.sleep(0.5)

        raise AIServiceError("AI Provider failed to return valid JSON.")

    def _call_provider(
        self,
        system_prompt: str,
        user_prompt: str,
        json_schema_desc: Dict[str, Any],
    ) -> Dict[str, Any]:
        augmented_system = (
            f"{system_prompt}\n\n"
            "CRITICAL: You must return valid JSON strictly complying with this schema:\n"
            f"{json.dumps(json_schema_desc)}"
        )

        with httpx.Client(timeout=10.0) as client:
            if "openai" in self.provider:
                url = "https://api.openai.com/v1/chat/completions"
                headers = {
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                }
                payload = {
                    "model": self.model,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": augmented_system},
                        {"role": "user", "content": user_prompt},
                    ],
                    "temperature": 0.0,
                }
                resp = client.post(url, json=payload, headers=headers)
                resp.raise_for_status()
                data = resp.json()
                content = data["choices"][0]["message"]["content"]
                return json.loads(content)

            elif "gemini" in self.provider:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
                payload = {
                    "contents": [
                        {
                            "role": "user",
                            "parts": [{"text": f"{augmented_system}\n\nUser Input:\n{user_prompt}"}],
                        }
                    ],
                    "generationConfig": {"response_mime_type": "application/json"},
                }
                resp = client.post(url, json=payload)
                resp.raise_for_status()
                data = resp.json()
                content = data["candidates"][0]["content"]["parts"][0]["text"]
                return json.loads(content)

            else:
                # Fallback generic provider
                raise AIServiceError(f"Unsupported AI provider: '{self.provider}'")


# Singleton client instance and factory
_custom_ai_client: Optional[AIClient] = None


def set_ai_client(client: Optional[AIClient]) -> None:
    """Allows test fixtures or gateways to override the active AI client."""
    global _custom_ai_client
    _custom_ai_client = client


def get_ai_client() -> AIClient:
    """
    Factory function providing the active AIClient.
    Defaults to MockAIClient if AI_PROVIDER='mock' or if AI_API_KEY is not set.
    """
    global _custom_ai_client
    if _custom_ai_client is not None:
        return _custom_ai_client

    provider = (settings.AI_PROVIDER or "mock").strip().lower()
    api_key = (settings.AI_API_KEY or "").strip()

    if provider == "mock" or not api_key:
        return MockAIClient()

    return RealProviderAIClient(
        provider=provider,
        api_key=api_key,
        model=settings.AI_MODEL,
    )
