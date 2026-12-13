@echo off
title MartinsBot - IA local
echo Instalando o Ollama...
winget install --id Ollama.Ollama -e
echo Baixando o modelo da IA...
ollama pull llama3.2:3b
echo Pronto. Agora e so ligar o bot com npm start e usar !ia no grupo.
pause
