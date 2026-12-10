#!/usr/bin/env bash
# Publica una versión de Halo en GitHub Releases, de donde la app se actualiza sola.
#
#   npm run publicar                      # parche: 0.2.1 → 0.2.2; notas = commits desde la anterior
#   npm run publicar -- menor             # 0.2.1 → 0.3.0  (también: mayor, o patch/minor/major)
#   npm run publicar -- 0.5.0 "Notas"     # versión y notas concretas
#
# En una terminal, antes de publicar enseña la versión y las notas y pide confirmación.
#
# 1. Pone la versión en package.json, tauri.conf.json y Cargo.toml, y hace commit y tag.
# 2. Compila en release y firma la actualización con la clave privada (~/.tauri/halo.key).
# 3. Crea el .dmg (para instalar a mano) y el latest.json (lo que consulta la app).
# 4. Publica la release con los tres ficheros.
#
# La clave privada no está en el repo. Sin ella no se pueden publicar actualizaciones que
# las apps instaladas acepten: guárdala también en un sitio seguro.
set -euo pipefail

REPO="CoSmOsHeaven/hoy"
CLAVE="${HALO_CLAVE:-$HOME/.tauri/halo.key}"

fallo() { echo "✗ $*" >&2; exit 1; }

cd "$(dirname "$0")/.."

# Rust instalado con Homebrew (rustup) no siempre está en el PATH de npm.
command -v cargo >/dev/null || export PATH="$HOME/homebrew/opt/rustup/bin:/opt/homebrew/opt/rustup/bin:$PATH"

ACTUAL="$(node -p 'require("./package.json").version')"
IFS=. read -r MAY MEN PAR <<<"$ACTUAL"
case "${1:-parche}" in
  parche | patch) VERSION="$MAY.$MEN.$((PAR + 1))" ;;
  menor | minor) VERSION="$MAY.$((MEN + 1)).0" ;;
  mayor | major) VERSION="$((MAY + 1)).0.0" ;;
  *) VERSION="$1" ;;
esac
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fallo "Uso: npm run publicar -- [parche|menor|mayor|X.Y.Z] [\"notas\"]"

# Sin notas: los commits desde la versión anterior, uno por línea.
NOTAS="${2:-}"
if [[ -z "$NOTAS" ]]; then
  ANTERIOR="$(git describe --tags --abbrev=0 2>/dev/null || true)"
  NOTAS="$(git log --no-merges --format='- %s' ${ANTERIOR:+"$ANTERIOR"..HEAD} | grep -v '^- Versión ' || true)"
fi
[[ "$(git branch --show-current)" == "main" ]] || fallo "Hay que publicar desde main."
git diff --quiet && git diff --cached --quiet || fallo "Hay cambios sin commit."
[[ -f "$CLAVE" ]] || fallo "No encuentro la clave privada en $CLAVE."
git rev-parse "v$VERSION" >/dev/null 2>&1 && fallo "La versión v$VERSION ya existe."
command -v gh >/dev/null || fallo "Falta gh (GitHub CLI)."

echo "Halo $ACTUAL → $VERSION"
echo "${NOTAS:-(sin notas)}"
if [[ -t 0 ]]; then
  read -r -p "¿Publicar? [s/N] " RESPUESTA
  [[ "$RESPUESTA" =~ ^[sS]$ ]] || fallo "Cancelado."
fi

echo "→ Versión $VERSION"
npm version "$VERSION" --no-git-tag-version --allow-same-version >/dev/null
node -e '
  const fs = require("fs"), p = "src-tauri/tauri.conf.json";
  const c = JSON.parse(fs.readFileSync(p, "utf8"));
  c.version = process.argv[1];
  fs.writeFileSync(p, JSON.stringify(c, null, 2) + "\n");
' "$VERSION"
# Solo la primera línea "version = …" (la del paquete), no las de las dependencias.
perl -0pi -e "s/^version = \"[^\"]*\"/version = \"$VERSION\"/m" src-tauri/Cargo.toml

echo "→ Tests"
npm test --silent >/dev/null || fallo "Fallan los tests."

echo "→ Compilando y firmando"
export TAURI_SIGNING_PRIVATE_KEY="$(cat "$CLAVE")"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}"
npm run tauri build -- --bundles app

PAQUETES="src-tauri/target.noindex/release/bundle/macos"
ACTUALIZACION="$PAQUETES/Halo.app.tar.gz"
[[ -f "$ACTUALIZACION" && -f "$ACTUALIZACION.sig" ]] || fallo "No se generó la actualización firmada."

SALIDA="src-tauri/target.noindex/release/publicar"
rm -rf "$SALIDA" && mkdir -p "$SALIDA/dmg"

echo "→ .dmg"
# El .dmg "bonito" de Tauri necesita controlar el Finder y falla a menudo; este es el sencillo.
cp -R "$PAQUETES/Halo.app" "$SALIDA/dmg/"
ln -s /Applications "$SALIDA/dmg/Aplicaciones"
hdiutil create -volname Halo -srcfolder "$SALIDA/dmg" -ov -format UDZO "$SALIDA/Halo.dmg" >/dev/null
rm -rf "$SALIDA/dmg" # la copia temporal de Halo.app ya está dentro del .dmg
cp "$ACTUALIZACION" "$SALIDA/Halo.app.tar.gz"

echo "→ latest.json"
node -e '
  const fs = require("fs");
  const [version, notas, firma, repo, salida] = process.argv.slice(1);
  const json = {
    version,
    notes: notas,
    pub_date: new Date().toISOString(),
    platforms: {
      "darwin-aarch64": {
        signature: fs.readFileSync(firma, "utf8").trim(),
        url: `https://github.com/${repo}/releases/download/v${version}/Halo.app.tar.gz`,
      },
    },
  };
  fs.writeFileSync(salida, JSON.stringify(json, null, 2) + "\n");
' "$VERSION" "$NOTAS" "$ACTUALIZACION.sig" "$REPO" "$SALIDA/latest.json"

echo "→ Commit, tag y push"
git add package.json package-lock.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock
git commit -qm "Versión $VERSION"
git tag "v$VERSION"
git push -q origin main "v$VERSION"

echo "→ Release"
gh release create "v$VERSION" \
  "$SALIDA/Halo.dmg" "$SALIDA/Halo.app.tar.gz" "$SALIDA/latest.json" \
  --repo "$REPO" --title "Halo $VERSION" --notes "${NOTAS:-Halo $VERSION}"

echo "✓ Publicada. Para instalarla a mano: https://github.com/$REPO/releases/latest/download/Halo.dmg"
