#!/usr/bin/env bash
# Patch Tauri AppImage for cross-distro EGL/GL compatibility (Arch, Fedora, etc.)
# Usage: ./scripts/patch-appimage.sh [appimage_dir]
set -euo pipefail

APPIMAGE_DIR="${1:-src-tauri/target/release/bundle/appimage}"
APPIMAGE=$(find "$APPIMAGE_DIR" -maxdepth 1 -name "*.AppImage" -type f 2>/dev/null | head -1)

if [ -z "$APPIMAGE" ]; then
  echo "::warning::No .AppImage found under $APPIMAGE_DIR — skipping patch"
  exit 0
fi

echo "--- Found AppImage: $APPIMAGE ---"
chmod +x "$APPIMAGE"

wget -q "https://github.com/AppImage/AppImageKit/releases/download/continuous/appimagetool-x86_64.AppImage" \
  -O appimagetool-x86_64.AppImage
chmod +x appimagetool-x86_64.AppImage

"$APPIMAGE" --appimage-extract

STRIP_LIBS=(
  libEGL.so libEGL.so.1
  libGL.so libGL.so.1
  libGLdispatch.so libGLdispatch.so.0
  libGLX.so libGLX.so.0
  libGLESv2.so libGLESv2.so.2
)
for lib in "${STRIP_LIBS[@]}"; do
  find squashfs-root -name "$lib" -type f -delete -o -name "$lib" -type l -delete 2>/dev/null || true
done
echo "--- Stripped bundled GL/EGL library patterns ---"

INNER_BIN=$(find squashfs-root -maxdepth 2 -name "*.desktop" | \
  xargs -I{} awk -F= '/^Exec=/{print $2; exit}' {} 2>/dev/null | \
  awk '{print $1}' | xargs basename 2>/dev/null || true)
if [ -z "$INNER_BIN" ]; then
  INNER_BIN=$(ls squashfs-root/usr/bin/ 2>/dev/null | head -1 || true)
fi
if [ -z "$INNER_BIN" ]; then
  echo "::error::Could not detect inner binary name — aborting patch"
  exit 1
fi
echo "--- Inner binary: $INNER_BIN ---"

cat > squashfs-root/AppRun << 'APPRUN_EOF'
#!/usr/bin/env bash
set -u
SELF="$(readlink -f "$0")"
APPDIR="${SELF%/*}"
export APPDIR
if ! locale -a 2>/dev/null | grep -qi "^${LANG:-C}$"; then
  export LANG="C.UTF-8"
  export LC_ALL="C.UTF-8"
fi
export NO_AT_BRIDGE=1
if [ -z "${EGL_PLATFORM:-}" ]; then
  if [ -n "${WAYLAND_DISPLAY:-}" ]; then
    export EGL_PLATFORM=wayland
  elif [ -n "${DISPLAY:-}" ]; then
    export EGL_PLATFORM=x11
  else
    export EGL_PLATFORM=surfaceless
  fi
fi
GLVND_DIRS=""
for d in /usr/share/glvnd/egl_vendor.d /etc/glvnd/egl_vendor.d; do
  [ -d "$d" ] && GLVND_DIRS="${GLVND_DIRS:+$GLVND_DIRS:}$d"
done
if [ -n "$GLVND_DIRS" ]; then
  export __EGL_VENDOR_LIBRARY_DIRS="$GLVND_DIRS"
fi
SYS_EGL=""
for p in /usr/lib/x86_64-linux-gnu/libEGL.so.1 /usr/lib64/libEGL.so.1 /usr/lib/libEGL.so.1; do
  if [ -f "$p" ]; then SYS_EGL="$p"; break; fi
done
if [ -n "$SYS_EGL" ]; then
  export LD_PRELOAD="${LD_PRELOAD:+$LD_PRELOAD:}$SYS_EGL"
fi
if [ "${LIBGL_ALWAYS_SOFTWARE:-0}" = "1" ]; then
  export GALLIUM_DRIVER=llvmpipe
  export WEBKIT_DISABLE_DMABUF_RENDERER=1
fi
SYS_LIB_PATHS="/usr/lib/x86_64-linux-gnu:/usr/lib64:/usr/lib"
BUNDLED_PATHS="${APPDIR}/usr/lib:${APPDIR}/lib"
export LD_LIBRARY_PATH="${SYS_LIB_PATHS}:${BUNDLED_PATHS}${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
exec "${APPDIR}/usr/bin/__INNER_BIN__" "$@"
APPRUN_EOF

sed -i 's/^          //' squashfs-root/AppRun 2>/dev/null || true
sed -i "s|__INNER_BIN__|${INNER_BIN}|g" squashfs-root/AppRun
chmod +x squashfs-root/AppRun

APPIMAGE_EXTRACT_AND_RUN=1 ARCH=x86_64 \
  ./appimagetool-x86_64.AppImage --comp gzip squashfs-root "$APPIMAGE"

rm -rf squashfs-root appimagetool-x86_64.AppImage
echo "::notice::AppImage patched successfully for cross-distro EGL compatibility"
