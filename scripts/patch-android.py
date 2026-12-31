import os
import shutil

RES_DIR = os.path.join("android", "app", "src", "main", "res")
MANIFEST_PATH = os.path.join("android", "app", "src", "main", "AndroidManifest.xml")
MAIN_ACT_PATH = os.path.join("android", "app", "src", "main", "java", "com", "templedash", "game", "MainActivity.java")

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

# Enable native 90Hz / 120Hz high-refresh-rate mode & keep-screen-on in MainActivity
MAIN_ACTIVITY_JAVA = """package com.templedash.game;

import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        requestHighestRefreshRate();
    }

    private void requestHighestRefreshRate() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Display display = getWindowManager().getDefaultDisplay();
            if (display == null) return;
            Display.Mode current = display.getMode();
            Display.Mode best = current;
            for (Display.Mode mode : display.getSupportedModes()) {
                boolean sameRes = mode.getPhysicalWidth() == current.getPhysicalWidth()
                        && mode.getPhysicalHeight() == current.getPhysicalHeight();
                if (sameRes && mode.getRefreshRate() > best.getRefreshRate()) {
                    best = mode;
                }
            }
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.preferredDisplayModeId = best.getModeId();
            params.preferredRefreshRate = best.getRefreshRate();
            getWindow().setAttributes(params);
        }
    }
}
"""

main_dir = os.path.dirname(MAIN_ACT_PATH)
if os.path.isdir(main_dir):
    with open(MAIN_ACT_PATH, "w", encoding="utf-8") as f:
        f.write(MAIN_ACTIVITY_JAVA)
    print("Patched MainActivity.java for 90Hz/120Hz high-refresh-rate mode.")

print("Patched Android icons and portrait orientation.")
