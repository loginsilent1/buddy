#!/usr/bin/env bash
#
# build-apk.sh — Build the PocketBuddy release APK for Android.
#
# Run this on a machine with the Android toolchain installed:
#   - JDK 17
#   - Node.js >= 22.21.0 (with yarn)
#   - Android SDK (accept licenses, install platform-tools, build-tools, platform 35)
#
# Output: android/app/build/outputs/apk/prod/release/app-prod-release.apk
#
# Usage:
#   ./scripts/build-apk.sh
#
# Optional env vars (set before running):
#   APP_RELEASE_STORE_PASSWORD, APP_RELEASE_KEY_PASSWORD
#   FIREBASE_FUNCTIONS_URL, SUPABASE_URL, SUPABASE_ANON_KEY,
#   PALSHUB_API_BASE_URL, GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID

set -euo pipefail

# Resolve repo root (script is in <root>/scripts/)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

echo "=== PocketBuddy release APK build ==="
echo "Root: $ROOT_DIR"
echo

# --- Prerequisite checks ---

echo "▶ Checking prerequisites..."

if ! command -v java >/dev/null 2>&1; then
  echo "✗ Java not found. Install JDK 17 (e.g. 'sdk install java 17.0.13-temurin' or apt install openjdk-17-jdk)."
  exit 1
fi

JAVA_VER=$(java -version 2>&1 | head -1)
echo "  Java: $JAVA_VER"

if ! command -v node >/dev/null 2>&1; then
  echo "✗ Node.js not found. Install Node.js >= 22.21.0 (nvm install 22.21.0)."
  exit 1
fi

NODE_VER=$(node --version)
echo "  Node: $NODE_VER"

if ! command -v yarn >/dev/null 2>&1; then
  echo "✗ yarn not found. Install with: npm install -g yarn"
  exit 1
fi

echo "  yarn: $(yarn --version)"

# Android SDK
if [ -z "${ANDROID_HOME:-}" ] && [ -z "${ANDROID_SDK_ROOT:-}" ]; then
  if [ -d "$HOME/Library/Android/sdk" ]; then
    export ANDROID_HOME="$HOME/Library/Android/sdk"
  elif [ -d "$HOME/Android/Sdk" ]; then
    export ANDROID_HOME="$HOME/Android/Sdk"
  else
    echo "✗ ANDROID_HOME not set and no default SDK location found."
    echo "  Set ANDROID_HOME to your Android SDK path (e.g. ~/Android/Sdk)."
    exit 1
  fi
fi

export ANDROID_HOME="${ANDROID_HOME:-$ANDROID_SDK_ROOT}"
echo "  Android SDK: $ANDROID_HOME"

if [ ! -d "$ANDROID_HOME" ]; then
  echo "✗ ANDROID_HOME directory does not exist: $ANDROID_HOME"
  exit 1
fi

# Ensure the SDK has the required packages (best-effort; won't fail if sdkmanager is absent)
SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
if [ -x "$SDKMANAGER" ]; then
  echo "  Installing/verifying Android SDK packages..."
  yes | "$SDKMANAGER" --licenses >/dev/null 2>&1 || true
  "$SDKMANAGER" "platform-tools" "platforms;android-35" "build-tools;35.0.0" >/dev/null 2>&1 || true
fi

echo

# --- Install dependencies ---

echo "▶ Installing dependencies..."
yarn install

# Restore enriched-markdown native assets (needed for RN native build)
if [ -f node_modules/react-native-enriched-markdown/postinstall.mjs ]; then
  echo "  Restoring enriched-markdown native assets..."
  INIT_CWD="$ROOT_DIR" node node_modules/react-native-enriched-markdown/postinstall.mjs
fi

echo

# --- Create .env ---

echo "▶ Creating .env..."

# Only write a field if the corresponding env var is set
ENV_LINES=()
add_env() {
  local key="$1" val="${!1:-}"
  if [ -n "$val" ]; then
    ENV_LINES+=("$key=$val")
  fi
}

add_env FIREBASE_FUNCTIONS_URL
add_env SUPABASE_URL
add_env SUPABASE_ANON_KEY
add_env PALSHUB_API_BASE_URL
add_env GOOGLE_IOS_CLIENT_ID
add_env GOOGLE_WEB_CLIENT_ID

# Always write the non-secret defaults
ENV_LINES+=(
  "APP_URL=pocketbuddy://app"
  "ENABLE_PALSHUB_INTEGRATION=true"
  "ENABLE_AUTHENTICATION=true"
  "ENABLE_OFFLINE_MODE=true"
)

printf '%s\n' "${ENV_LINES[@]}" > .env
echo "  .env written ($(wc -l < .env) lines)"
echo "  (set FIREBASE_FUNCTIONS_URL, SUPABASE_URL, etc. as env vars before running if needed)"
echo

# --- Build the APK ---

echo "▶ Building release APK (this can take 10–30 minutes)..."
echo

cd android

# ORG_GRADLE_PROJECT_rnllamaBuildFromSource tells llama.rn to build from source,
# matching the release pipeline. Only the env var beats the gradle.properties value.
ORG_GRADLE_PROJECT_rnllamaBuildFromSource=true \
RNLLAMA_SKIP_POSTINSTALL=1 \
./gradlew assembleProdRelease --no-daemon

cd "$ROOT_DIR"

# --- Report output ---

APK_PATH="android/app/build/outputs/apk/prod/release/app-prod-release.apk"

echo
echo "=== Build complete ==="
if [ -f "$APK_PATH" ]; then
  APK_SIZE=$(du -h "$APK_PATH" | cut -f1)
  echo "✓ APK: $ROOT_DIR/$APK_PATH"
  echo "  Size: $APK_SIZE"
  echo
  echo "Install on your phone:"
  echo "  adb install $APK_PATH"
  echo "  (or copy the APK to your phone and tap to install)"
else
  echo "✗ APK not found at expected path: $APK_PATH"
  echo "  Searching for any built APKs..."
  find android/app/build/outputs/apk -name "*.apk" -type f 2>/dev/null || true
  exit 1
fi
