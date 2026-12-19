plugins {
    id("com.android.application")
}

android {
    namespace = "com.nirune.comix"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.nirune.comix"
        minSdk = 24
        targetSdk = 34
        versionCode = 14
        versionName = "1.10.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
        debug {
            isMinifyEnabled = false
            isDebuggable = true
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.11.0")
}
