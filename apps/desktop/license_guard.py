# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.

"""
Verificador de licença RSA-2048 (PKCS#1 v1.5 + SHA-256) 100% Python stdlib.
Compatível com chaves WKLN1.<payload>.<assinatura> geradas por scripts/generate-license.ps1.
"""

import base64
import datetime
import hashlib
import hmac
import re
import subprocess
import uuid
from pathlib import Path

# Preenchidos automaticamente pelo build-portable-zip.ps1 (somente chave PÚBLICA)
RSA_MODULUS_B64 = "__WORKLINE_RSA_MODULUS_B64__"
RSA_EXPONENT_B64 = "__WORKLINE_RSA_EXPONENT_B64__"
EXPECTED_VERSION_TAG = "__WORKLINE_VERSION_TAG__"

SHA256_ASN1_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")
_MAC_HEX_RE = re.compile(r"^[0-9A-F]{12}$")


def normalize_mac(raw: str) -> str:
    cleaned = re.sub(r"[^0-9A-Fa-f]", "", raw or "").upper()
    if not _MAC_HEX_RE.match(cleaned) or cleaned == "000000000000":
        return ""
    return ":".join(cleaned[i : i + 2] for i in range(0, 12, 2))


def get_machine_macs() -> list[str]:
    macs: list[str] = []
    seen: set[str] = set()

    def _add(candidate: str) -> None:
        norm = normalize_mac(candidate)
        if norm and norm not in seen:
            seen.add(norm)
            macs.append(norm)

    try:
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        res = subprocess.run(
            ["getmac", "/fo", "csv", "/nh"],
            capture_output=True,
            text=True,
            timeout=5,
            creationflags=creationflags,
        )
        if res.returncode == 0 and res.stdout:
            for line in res.stdout.splitlines():
                parts = [p.strip().strip('"') for p in line.split(",")]
                if parts:
                    _add(parts[0])
    except Exception:
        pass

    try:
        node = uuid.getnode()
        if (node >> 40) & 1 == 0 or not macs:
            _add(f"{node:012X}")
    except Exception:
        pass

    return macs


def get_primary_machine_mac() -> str:
    macs = get_machine_macs()
    return macs[0] if macs else "INDISPONIVEL"


def is_license_enforced() -> bool:
    return (
        not RSA_MODULUS_B64.startswith("__")
        and not RSA_EXPONENT_B64.startswith("__")
        and len(RSA_MODULUS_B64) > 32
    )


def _b64url_decode(data: str) -> bytes:
    s = data.replace("-", "+").replace("_", "/")
    pad = (-len(s)) % 4
    if pad:
        s += "=" * pad
    return base64.b64decode(s)


def _verify_rsa_pkcs1_sha256(payload: bytes, signature: bytes) -> bool:
    n_bytes = base64.b64decode(RSA_MODULUS_B64)
    e_bytes = base64.b64decode(RSA_EXPONENT_B64)
    n = int.from_bytes(n_bytes, "big")
    e = int.from_bytes(e_bytes, "big")
    k = len(n_bytes)
    if len(signature) != k:
        return False

    sig_int = int.from_bytes(signature, "big")
    if sig_int >= n:
        return False

    em = pow(sig_int, e, n).to_bytes(k, "big")
    digest_info = SHA256_ASN1_PREFIX + hashlib.sha256(payload).digest()
    ps_len = k - len(digest_info) - 3
    if ps_len < 8:
        return False

    expected = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + digest_info
    return hmac.compare_digest(em, expected)


def verify_license_key(license_key: str) -> tuple[bool, str]:
    if not is_license_enforced():
        return True, "OK"

    try:
        parts = (license_key or "").strip().split(".")
        if len(parts) != 3 or parts[0] != "WKLN1":
            return False, "Formato de chave inválido."

        payload_bytes = _b64url_decode(parts[1])
        sig_bytes = _b64url_decode(parts[2])

        if not _verify_rsa_pkcs1_sha256(payload_bytes, sig_bytes):
            return False, "Assinatura da chave inválida."

        fields = payload_bytes.decode("utf-8").split("|")
        if len(fields) < 4:
            return False, "Conteúdo da chave inválido."

        version_tag, exp_date, user_name = fields[0], fields[1], fields[2]
        if EXPECTED_VERSION_TAG and not EXPECTED_VERSION_TAG.startswith("__"):
            if version_tag.lower() != EXPECTED_VERSION_TAG.lower():
                return False, "Esta chave pertence a outra versão do WorkLine."

        if exp_date != "NEVER":
            exp = datetime.date.fromisoformat(exp_date)
            today_utc = datetime.datetime.now(datetime.timezone.utc).date()
            if today_utc > exp:
                return False, f"Licença expirada em {exp_date}. Solicite uma nova chave."

        if len(fields) >= 5:
            bound_raw = fields[4].strip().upper()
            if bound_raw and bound_raw != "ANY":
                bound_mac = normalize_mac(bound_raw)
                if not bound_mac or bound_mac not in get_machine_macs():
                    return False, "Esta licença está vinculada a outro computador (MAC não corresponde)."

        return True, f"Licença válida para {user_name}"
    except Exception:
        return False, "Chave de licença inválida."


def load_saved_license(data_dir: Path) -> tuple[bool, str]:
    if not is_license_enforced():
        return True, "OK"
    lic_file = data_dir / ".license"
    if not lic_file.exists():
        return False, ""
    try:
        saved_key = lic_file.read_text(encoding="utf-8").strip()
        return verify_license_key(saved_key)
    except Exception:
        return False, ""


def save_license_key(data_dir: Path, license_key: str) -> None:
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / ".license").write_text(license_key.strip(), encoding="utf-8")
