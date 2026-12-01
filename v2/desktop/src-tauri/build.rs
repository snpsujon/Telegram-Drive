use std::env;
use std::fs;
use std::path::PathBuf;

fn copy_android_sources() {
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let src_dir = manifest_dir.join("android");
    let Some(project_path) = env::var_os("TAURI_ANDROID_PROJECT_PATH").map(PathBuf::from) else {
        return;
    };
    let dest_dir = project_path.join("app/src/main/java/com/telegramdrive/app");
    if !dest_dir.exists() {
        return;
    }
    for name in ["SharedFiles.kt", "SharePlugin.kt", "PushPlugin.kt", "TelegramDriveMessagingService.kt", "MainActivity.kt"] {
        let from = src_dir.join(name);
        let to = dest_dir.join(name);
        if from.exists() {
            let _ = fs::copy(&from, &to);
        }
    }
}

fn inject_share_intent_filters() {
    let filters = r#"
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="video/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="audio/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND_MULTIPLE" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND_MULTIPLE" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="video/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND_MULTIPLE" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="audio/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND_MULTIPLE" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/*" />
            </intent-filter>
"#
    .trim()
    .to_string();

    let _ = tauri_plugin::mobile::update_android_manifest("SHARE TARGET", "activity", filters);
}

fn main() {
    copy_android_sources();
    if env::var("TARGET_OS").as_deref() == Ok("android") {
        inject_share_intent_filters();
    }
    tauri_build::build();
}
