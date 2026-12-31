import os
import shutil

RES_DIR = os.path.join("android", "app", "src", "main", "res")
MANIFEST_PATH = os.path.join("android", "app", "src", "main", "AndroidManifest.xml")

MIPMAPS = [
    "mipmap-mdpi",
    "mipmap-hdpi",
    "mipmap-xhdpi",
    "mipmap-xxhdpi",
    "mipmap-xxxhdpi",
]

for folder in MIPMAPS:
    target = os.path.join(RES_DIR, folder)
    if os.path.isdir(target):
        shutil.copy("icons/icon-192.png", os.path.join(target, "ic_launcher.png"))
        shutil.copy("icons/icon-192.png", os.path.join(target, "ic_launcher_round.png"))
        shutil.copy("icons/icon-512.png", os.path.join(target, "ic_launcher_foreground.png"))

if os.path.isfile(MANIFEST_PATH):
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        txt = f.read()
    if "android:screenOrientation" not in txt and 'android:exported="true"' in txt:
        txt = txt.replace(
            'android:exported="true"',
            'android:exported="true"\n            android:screenOrientation="portrait"',
            1,
        )
        with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
            f.write(txt)

print("Patched Android icons and portrait orientation.")
