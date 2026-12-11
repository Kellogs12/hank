package com.notdxbi.dxbi.tv.phone

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.notdxbi.dxbi.tv.Downloads
import com.notdxbi.dxbi.tv.R

/** A link from an addon or a page: web links only, and a link no app opens says so instead of crashing */
fun openLink(context: Context, url: String?) {
    val uri = url?.let(Uri::parse) ?: return
    if (uri.scheme?.lowercase() !in setOf("http", "https")) return
    try {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (_: Exception) {
        Downloads.toast(context, context.getString(R.string.no_app_for_link_phone))
    }
}
