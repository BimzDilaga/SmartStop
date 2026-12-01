package com.smartstop.app

import android.app.Activity
import android.os.Build
import android.view.View
import android.view.WindowInsets

// Android 15+ uses edge-to-edge for target SDK 35.
fun Activity.applySystemBarInsets() {
    if (Build.VERSION.SDK_INT >= 35) {
        val root = findViewById<View>(android.R.id.content)
        root.setOnApplyWindowInsetsListener { view, insets ->
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            val ime = insets.getInsets(WindowInsets.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            insets
        }
        root.requestApplyInsets()
    }
}
