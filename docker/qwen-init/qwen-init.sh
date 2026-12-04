
#!/bin/sh

set -eu

MODEL="${OLLAMA_DEFAULT_MODEL:-qwen2.5-coder:7b}"
OLLAMA_HOST="${OLLAMA_HOST:-http://ollama:11434}"

export OLLAMA_HOST

echo "========================================"
echo "       JQUBE OLLAMA MODEL INIT"
echo "========================================"
echo "Ollama endpoint: $OLLAMA_HOST"
echo "Required model:  $MODEL"

# 1. Wait for Ollama
echo "[INIT] Waiting for Ollama..."

ATTEMPTS=0
MAX_ATTEMPTS=60

until ollama list >/dev/null 2>&1; do
    ATTEMPTS=$((ATTEMPTS + 1))

    if [ "$ATTEMPTS" -ge "$MAX_ATTEMPTS" ]; then
        echo "[ERROR] Ollama did not become available."
        exit 1
    fi

    sleep 3
done

echo "[OK] Ollama is accessible."

# 2. Check whether model already exists
if ollama list | awk 'NR > 1 {print $1}' | grep -Fxq "$MODEL"; then
    echo "[OK] Model already installed: $MODEL"
else
    # 3. Pull missing model
    echo "[INIT] Model missing. Downloading: $MODEL"

    if ! ollama pull "$MODEL"; then
        echo "[ERROR] Failed to download model: $MODEL"
        exit 1
    fi
fi

# 4. Verify installation
if ! ollama list | awk 'NR > 1 {print $1}' | grep -Fxq "$MODEL"; then
    echo "[ERROR] Model verification failed."
    exit 1
fi

echo "[SUCCESS] Model is installed and available."
echo "[SUCCESS] JQUBE Ollama initialization completed."