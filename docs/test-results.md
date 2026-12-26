# Verification report · 26 December 2026

## Results observed

| Check | Observed result |
|---|---|
| `npm run lint` | Ruff and Prettier passed. |
| `npm test` | **31 Python tests passed** (including PII over-masking preservation, TIFF rejection, and `maxsim`/calibration tests). Both TypeScript workspaces passed strict typechecking. |
| `npm audit` | **`0 vulnerabilities`** (down from 14: 6 high, 8 moderate) via targeted overrides (`query-string@10.0.1`, `glob@14.0.9`, `minimatch@11.0.27`, `zod@4.6.7`) and Hermes-safe CJS shim `apps/mobile/shims/query-string-cjs.js`. |
| `pip-audit` | 1 upstream unpatched advisory: **Pillow `13.0.0` `CVE-2026-137940`** (`ImageMath` divide/modulo on crafted TIFF mode-`I`; no fixed release exists on PyPI yet). App restricts decoding to `formats=["JPEG", "PNG"]`, never imports `ImageMath`, and a regression test asserts TIFF uploads return HTTP `422`. |
| ML & Semantic RAG | Local `intfloat/multilingual-e5-base` (`exemplar-max`, `e52eb4b1...`, 598.2 KB): Holdout-80 `macro-F1=0.8217` (`100%` precision at `42.5%` coverage, threshold `0.84`), LOTO-51 `0.8453` (`96.1%` Top-3), Multi-66 `0.874`. Contextual `pgvector` index holds `673` non-sensitive rows (`LOTO R@3=0.922`, `Multi R@3=0.985`). See [model card](models.md). |
| LLM orchestration & fallback | Optional Sarvam `sarvam-105b-conversations` (`0.8750` Holdout A / `0.9687` Multi C, `119 ms`) and CommandCode `deepseek/deepseek-v4-flash` (`1.0000` Holdout A / `1.0000` Multi C at `max_tokens=512`; LangGraph redacted officer triage synthesis verified live). Strictly skipped on restricted/risky cases. |
| Voice STT | Live `/api/v1/intake/sessions/{id}/audio?consent=true` verified with real WebM/Opus and M4A/AAC clips via Sarvam `saaras:v4` (`409–565 ms`, exact MR/HI/EN with phone redaction) plus fixed offline `faster-whisper-small` (`av==19.1.0` single-decode PyAV resampler, verified locally across EN/HI/MR and import-checked in container). |
| Live E2E & Langfuse v2 | All Compose services healthy (`db`, `redis`, `langfuse-db`, `langfuse`, `api`, `worker`, `scheduler`). Marathi complaint `CR-6690ED8D0FBC47F4` → `ASSIGNED` (`analysis`, `work_order`, `mock_ack`), contextual E5 evidence `GRV-00326`, `GRV-00308`, `GRV-00491`, CommandCode synthesis summary, and **6-span Langfuse v2 trace** verified live at `http://127.0.0.1:3090`. Restricted case `CR-B3677691D161463F` verified no evidence, no external LLM synthesis, visible to `safety` reviewer only. |
| Mobile Android APK | Expo export passed for Android and iOS Hermes bundles. Compiled **`apps/mobile/android/app/build/outputs/apk/release/app-release.apk`** (`74 MB`, SHA-256 `76496909f61076dd47b70f1a4ba7985e4311a55640d02e0ee1b8a2c8176b5510`), `apksigner verify`: **Verifies (v2 scheme, debug preview keystore)**, `compileSdk 36`, `targetSdk 36`, `minSdk 24`, contains SQLCipher (`libexpo-sqlite.so`), Hermes VM, Reanimated for `arm64-v8a` and `x86_64`, and `2.64 MB` Hermes bundle. |
| OpenAPI | Regenerated `docs/openapi.json` (`29` paths). |

## Remaining items requiring external hardware or accounts

- **Physical Android device / iOS**: `adb devices -l` reported no physical device attached. Production release keystore signing, on-device SQLCipher/camera/audio/offline tests, and iOS Xcode signing require target devices and signing credentials.
- **Public Langfuse trace URL**: Local self-hosted Langfuse v2 (`http://127.0.0.1:3090`) is live and verified with full 6-span traces; an internet-reachable public judging link requires external hosting or Langfuse Cloud credentials.
- **Upstream Pillow advisory**: Re-scan and upgrade Pillow once a patched release above `13.0.0` fixing `CVE-2026-137940` is published on PyPI.
