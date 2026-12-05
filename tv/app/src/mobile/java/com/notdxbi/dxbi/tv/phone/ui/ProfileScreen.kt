package com.notdxbi.dxbi.tv.phone.ui

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.BugReport
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Subtitles
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.notdxbi.dxbi.tv.phone.Airing
import com.notdxbi.dxbi.tv.phone.Load
import com.notdxbi.dxbi.tv.phone.Stremio
import com.notdxbi.dxbi.tv.phone.Title
import com.notdxbi.dxbi.tv.phone.Viewer
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

// ---------------------------------------------------------------------------------------------------
// Profile: the account, its lists, and settings

@Composable
fun ProfileScreen(
    stremio: Stremio,
    onOpen: (Title) -> Unit,
    onLibrary: () -> Unit,
    onDownloads: () -> Unit,
    onCustomiseHome: () -> Unit,
    onSettings: () -> Unit,
    onStremioSettings: () -> Unit,
    onStats: () -> Unit,
) {
    val account by stremio.account.collectAsState()
    val viewers by stremio.viewers.collectAsState()
    val viewer by stremio.viewer.collectAsState()
    val myList by stremio.myList.collectAsState()
    val continueWatching by stremio.continueWatching.collectAsState()
    var reporting by rememberSaveable { mutableStateOf(false) }
    if (reporting) ReportDialog(stremio) { reporting = false }
    var tracking by rememberSaveable { mutableStateOf(false) }
    if (tracking) TrackingDialog(stremio) { tracking = false }
    var debrid by rememberSaveable { mutableStateOf(false) }
    if (debrid) DebridDialog(stremio) { debrid = false }
    LazyColumn(
        Modifier.fillMaxSize().background(Dx.Background).windowInsetsPadding(WindowInsets.safeDrawing),
        contentPadding = PaddingValues(bottom = 24.dp + LocalBarSpace.current),
    ) {
        item {
            Column(Modifier.fillMaxWidth().padding(top = 24.dp, bottom = 18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.size(76.dp).clip(CircleShape).background(Dx.Raised), contentAlignment = Alignment.Center) {
                    Icon(Icons.Filled.Person, contentDescription = null, tint = Dx.Muted, modifier = Modifier.size(46.dp))
                }
                Spacer(Modifier.height(12.dp))
                Text(account?.email ?: "Not signed in", style = MaterialTheme.typography.titleMedium, color = Dx.Text)
            }
        }
        // Who's watching: each viewer has their own library, progress and stats (as on the desktop and TV)
        if (viewers.isNotEmpty()) item { WhoIsWatching(stremio, viewers, viewer) }
        if (continueWatching.isNotEmpty()) item {
            PosterRow("Continue Watching", continueWatching.map { it.title }, onOpen = onOpen)
        }
        // (an empty My List was a heading over a blank gap: it shows once something's in it)
        val listed = myList.flatMap { it.items }
        if (listed.isNotEmpty()) item { PosterRow(myList.firstOrNull()?.name ?: "My List", listed, onMore = onLibrary, onOpen = onOpen) }
        item {
            Column(Modifier.padding(top = 6.dp)) {
                Line(Icons.Filled.VideoLibrary, "Library", "Everything you've added or watched", onClick = onLibrary)
                Line(Icons.Filled.Download, "Downloads", "Films and episodes saved to watch offline", onClick = onDownloads)
                Line(Icons.Filled.BarChart, "Your stats", "How long you've watched, what and when", onClick = onStats)
                Line(Icons.Filled.Checklist, "Tracking", "AniList, MyAnimeList, Trakt and Simkl") { tracking = true }
                Line(Icons.Filled.Key, "Debrid accounts", "Real-Debrid, TorBox, AllDebrid and Premiumize, for caching progress") { debrid = true }
                Line(Icons.Filled.Tune, "Customise Home", "Order and hide Home's rows", onClick = onCustomiseHome)
                Line(Icons.Filled.Settings, "Hank settings", "Rows, reviews, skipping, watch party and more", onClick = onSettings)
                Line(Icons.Filled.Subtitles, "Playback & subtitles", "Languages, subtitles, next episode, streaming server", onClick = onStremioSettings)
                Line(Icons.Filled.BugReport, "Report a problem", "Tell Hank's developer what went wrong") { reporting = true }
                // (signing out of a guest session goes back to the sign-in screen)
                if (account?.signedIn == true) Line(Icons.AutoMirrored.Filled.ExitToApp, "Sign out", account?.email) { stremio.signOut() }
                else Line(Icons.AutoMirrored.Filled.ExitToApp, "Sign in", "Your library, progress and addons on every device") { stremio.signOut() }
            }
        }
    }
}

/** Who's watching: tap someone to switch, + to add a viewer, press and hold to remove one */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
private fun WhoIsWatching(stremio: Stremio, viewers: List<Viewer>, current: Viewer?) {
    var adding by rememberSaveable { mutableStateOf(false) }
    var removing by remember { mutableStateOf<Viewer?>(null) }
    // On a kids profile, leaving it asks for the parental PIN first (Hank checks it; with no PIN set, anything passes)
    val context = LocalContext.current
    var pinFor by remember { mutableStateOf<((String?) -> Unit)?>(null) }
    val wrongPin = { Toast.makeText(context, "That isn't the parental PIN.", Toast.LENGTH_SHORT).show() }
    fun withPin(action: (String?) -> Unit) {
        if (current?.kids == true) pinFor = action else action(null)
    }
    pinFor?.let { action -> PinDialog(onPin = { action(it); pinFor = null }, onClose = { pinFor = null }) }
    if (adding) AddViewerDialog(onAdd = { name -> withPin { stremio.addViewer(name, it, wrongPin) }; adding = false }, onClose = { adding = false })
    removing?.let { v ->
        AlertDialog(
            onDismissRequest = { removing = null },
            title = { Text("Remove ${v.name}?") },
            text = { Text("Their list, progress and stats on Hank go too. Titles in your Stremio library stay.", color = Dx.Muted) },
            confirmButton = { TextButton(onClick = { withPin { stremio.removeViewer(v.id, it, wrongPin) }; removing = null }) { Text("Remove") } },
            dismissButton = { TextButton(onClick = { removing = null }) { Text("Cancel") } },
        )
    }
    Column(Modifier.padding(bottom = 14.dp)) {
        Text("Who's watching", color = Dx.Text, style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(horizontal = Gutter, vertical = 6.dp))
        LazyRow(contentPadding = PaddingValues(horizontal = Gutter), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            items(viewers, key = { it.id }) { v ->
                val on = v.id == current?.id
                Column(
                    Modifier.width(64.dp).clip(RoundedCornerShape(10.dp)).combinedClickable(
                        onClickLabel = "Switch to ${v.name}",
                        onClick = { if (!on) withPin { stremio.chooseViewer(v.id, it, wrongPin) } },
                        onLongClickLabel = "Remove ${v.name}",
                        onLongClick = { if (viewers.size > 1) removing = v },
                    ).padding(vertical = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box(Modifier.clip(RoundedCornerShape(12.dp)).background(if (on) Color.White else Color.Transparent).padding(2.dp)) {
                        ViewerBadge(v.name, v.colour, 52.dp)
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(v.name + if (v.kids) " (kids)" else "", color = if (on) Dx.Text else Dx.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            item(key = "add") {
                Column(Modifier.width(64.dp).clip(RoundedCornerShape(10.dp)).clickable(onClickLabel = "Add a viewer") { adding = true }.padding(vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.padding(2.dp).size(52.dp).clip(RoundedCornerShape(10.dp)).background(Dx.Raised), contentAlignment = Alignment.Center) {
                        Text("+", color = Dx.Text, style = MaterialTheme.typography.headlineSmall)
                    }
                    Spacer(Modifier.height(6.dp))
                    Text("Add", color = Dx.Muted, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun PinDialog(onPin: (String) -> Unit, onClose: () -> Unit) {
    var pin by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Parental PIN") },
        text = {
            OutlinedTextField(value = pin, onValueChange = { pin = it.filter(Char::isDigit).take(8) }, singleLine = true, label = { Text("PIN") },
                visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword))
        },
        confirmButton = { TextButton(onClick = { onPin(pin) }) { Text("OK") } },
        dismissButton = { TextButton(onClick = onClose) { Text("Cancel") } },
    )
}

@Composable
private fun AddViewerDialog(onAdd: (String) -> Unit, onClose: () -> Unit) {
    var name by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Add a viewer") },
        text = {
            Column {
                Text("Someone else who watches here gets their own list, progress and stats.", color = Dx.Muted, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(value = name, onValueChange = { name = it.take(20) }, singleLine = true, label = { Text("Name") }, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = { TextButton(enabled = name.isNotBlank(), onClick = { onAdd(name) }) { Text("Add") } },
        dismissButton = { TextButton(onClick = onClose) { Text("Cancel") } },
    )
}

/** Report a problem: what went wrong, sent with dx.bi's own report (as on the desktop and TV) */
@Composable
private fun TrackingDialog(stremio: Stremio, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var state by remember { mutableStateOf<JSONObject?>(null) }
    // (a sign-in is picked up by the page, back from the browser: asked again every 2 seconds)
    LaunchedEffect(Unit) {
        while (true) {
            state = stremio.tracking("state") as? JSONObject
            delay(2000)
        }
    }
    fun act(op: String, site: String? = null) = scope.launch {
        val r = if (site == null) stremio.tracking(op) else stremio.tracking(op, site)
        if (op == "connect") (r as? String)?.takeIf { it.isNotEmpty() }?.let { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(it))) }
        state = stremio.tracking("state") as? JSONObject
    }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Tracking") },
        text = {
            val s = state
            if (s == null) CircularProgressIndicator()
            else Column {
                Text("For ${s.optString("viewer")}, on this phone. What you watch past 80% is marked watched there, and what's watched on Trakt or Simkl shows here when you open a title.", color = Dx.Muted, style = MaterialTheme.typography.bodySmall)
                val services = s.optJSONArray("services")
                for (i in 0 until (services?.length() ?: 0)) {
                    val a = services!!.getJSONObject(i)
                    val site = a.optString("id")
                    val name = a.optString("name")
                    Row(Modifier.fillMaxWidth().padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(name, color = Dx.Text, style = MaterialTheme.typography.titleSmall)
                            val status = when {
                                !a.optBoolean("ready") -> "Not set up in this version of Hank yet"
                                a.optBoolean("waiting") -> "Waiting for the sign-in…"
                                a.optBoolean("connected") -> "Connected" + a.optString("account").let { if (it.isEmpty()) "" else " as $it" }
                                a.optBoolean("signedOut") -> "Signed out: connect again"
                                else -> "Not connected"
                            }
                            Text(status, color = Dx.Faint, style = MaterialTheme.typography.bodySmall)
                            // Trakt and Simkl: a code to type on the page that opened
                            a.optString("code").takeIf { a.optBoolean("waiting") && it.isNotEmpty() }?.let {
                                Text("Enter this code there: $it", color = Dx.Text, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            }
                        }
                        when {
                            !a.optBoolean("ready") -> {}
                            a.optBoolean("waiting") -> TextButton(onClick = { act("cancel") }) { Text("Cancel") }
                            a.optBoolean("connected") -> TextButton(onClick = { act("disconnect", site) }) { Text("Disconnect") }
                            else -> Button(onClick = { act("connect", site) }) { Text("Connect") }
                        }
                    }
                }
                s.optString("last").takeIf { it.isNotEmpty() }?.let { Text(it, color = Color(0xFF8EE59A), style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 12.dp)) }
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text("Done") } },
    )
}

/** Debrid accounts (dx.bi's own, as on the desktop and TV): keys stay on this phone and only go to their own service */
@Composable
private fun DebridDialog(stremio: Stremio, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var services by remember { mutableStateOf<JSONArray?>(null) }
    var checking by remember { mutableStateOf<String?>(null) }
    // (typed keys live only here, never saved by Compose's state across restarts)
    val typed = remember { mutableStateMapOf<String, String>() }
    LaunchedEffect(Unit) {
        services = stremio.debrid("state") as? JSONArray
        (stremio.debrid("refresh") as? JSONArray)?.let { services = it }
    }
    fun act(id: String, op: String, vararg args: Any?) = scope.launch {
        checking = id
        (stremio.debrid(op, id, *args) as? JSONArray)?.let { services = it }
        checking = null
        typed.remove(id)
    }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Debrid accounts") },
        text = {
            val list = services
            if (list == null) CircularProgressIndicator()
            else Column(Modifier.verticalScroll(rememberScrollState())) {
                Text("Optional. Keys stay on this phone: they aren't synced, and each goes only to its own service. Your addons keep their own debrid settings.", color = Dx.Muted, style = MaterialTheme.typography.bodySmall)
                for (i in 0 until list.length()) {
                    val a = list.getJSONObject(i)
                    val id = a.optString("id")
                    val name = a.optString("name")
                    val busy = checking == id
                    Column(Modifier.fillMaxWidth().padding(top = 14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(name, color = Dx.Text, style = MaterialTheme.typography.titleSmall)
                                Text(if (busy) "Checking with $name…" else a.optString("status"), color = Dx.Faint, style = MaterialTheme.typography.bodySmall)
                            }
                            if (a.optBoolean("usable") && a.optBoolean("added") && !busy) TextButton(onClick = { act(id, "remove") }) { Text("Remove") }
                        }
                        if (a.optBoolean("usable") && !a.optBoolean("added") && !busy) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(
                                    value = typed[id].orEmpty(),
                                    onValueChange = { typed[id] = it.trim() },
                                    placeholder = { Text("API key") },
                                    singleLine = true,
                                    visualTransformation = PasswordVisualTransformation(),
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false),
                                    modifier = Modifier.weight(1f),
                                )
                                TextButton(enabled = typed[id].orEmpty().isNotEmpty(), onClick = { act(id, "add", typed[id].orEmpty()) }) { Text("Add") }
                            }
                            a.optString("page").takeIf { it.startsWith("https://") }?.let { page ->
                                TextButton(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(page))) }) { Text("Get your key") }
                            }
                        }
                        a.optString("note").takeIf { it.isNotEmpty() }?.let { Text(it, color = Dx.Accent, style = MaterialTheme.typography.bodySmall) }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text("Done") } },
    )
}

@Composable
private fun ReportDialog(stremio: Stremio, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    var text by rememberSaveable { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var code by remember { mutableStateOf<String?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = { if (!sending) onClose() },
        title = { Text(if (code != null) "Report sent" else "Report a problem") },
        text = {
            Column {
                if (code != null) {
                    Text("Thanks! Your report code is $code.\nPost it in Hank's Discord (#bug-reports) so it can be matched to you.", color = Dx.Text)
                } else {
                    Text("What went wrong, and what were you doing? Hank adds its version, this phone's model, your settings, addon names and recent errors. No passwords, keys or stream links are sent.", color = Dx.Muted, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(value = text, onValueChange = { text = it }, minLines = 4, maxLines = 8, modifier = Modifier.fillMaxWidth())
                    problem?.let { Text(it, color = Dx.Accent, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 8.dp)) }
                }
            }
        },
        confirmButton = {
            if (code != null) TextButton(onClick = onClose) { Text("OK") }
            else TextButton(enabled = !sending, onClick = {
                sending = true
                problem = null
                scope.launch {
                    stremio.report(text).onSuccess { code = it }.onFailure { problem = it.message ?: "Couldn't send the report. Try again in a moment." }
                    sending = false
                }
            }) { Text(if (sending) "Sending…" else "Send report") }
        },
        dismissButton = { if (code == null) TextButton(enabled = !sending, onClick = onClose) { Text("Cancel") } },
    )
}

@Composable
fun Line(icon: ImageVector, title: String, note: String?, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = Gutter, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, contentDescription = null, tint = Dx.Muted)
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            Text(title, color = Dx.Text, style = MaterialTheme.typography.titleSmall)
            note?.let { Text(it, color = Dx.Faint, style = MaterialTheme.typography.bodySmall) }
        }
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = Dx.Faint)
    }
}

// ---------------------------------------------------------------------------------------------------
// Signing in (with a Stremio account)

@Composable
fun SignInScreen(stremio: Stremio) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var busy by rememberSaveable { mutableStateOf(false) }
    var problem by rememberSaveable { mutableStateOf<String?>(null) }
    val field = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = Dx.Text, unfocusedBorderColor = Dx.Line, focusedContainerColor = Dx.Raised, unfocusedContainerColor = Dx.Raised,
        focusedLabelColor = Dx.Muted, unfocusedLabelColor = Dx.Faint, cursorColor = Dx.Accent,
    )
    Column(
        Modifier.fillMaxSize().background(Dx.Background).windowInsetsPadding(WindowInsets.safeDrawing).imePadding().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Logo(52.sp)
        Spacer(Modifier.height(28.dp))
        Text("Sign in", style = MaterialTheme.typography.headlineMedium, color = Dx.Text)
        Text("With your Stremio account: your addons, library and progress come with it.", color = Dx.Muted, style = MaterialTheme.typography.bodyMedium)
        Spacer(Modifier.height(20.dp))
        OutlinedTextField(email, { email = it }, label = { Text("Email") }, singleLine = true, colors = field,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(password, { password = it }, label = { Text("Password") }, singleLine = true, colors = field,
            visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), modifier = Modifier.fillMaxWidth())
        problem?.let { Text(it, color = Dx.Accent, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 10.dp)) }
        Spacer(Modifier.height(20.dp))
        Button(
            onClick = {
                busy = true
                problem = null
                scope.launch {
                    problem = stremio.signIn(email.trim(), password)
                    busy = false
                }
            },
            enabled = !busy && email.isNotBlank() && password.isNotEmpty(),
            colors = ButtonDefaults.buttonColors(containerColor = Dx.Accent),
            shape = RoundedCornerShape(6.dp),
            modifier = Modifier.fillMaxWidth().height(50.dp),
        ) {
            if (busy) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
            else Text("Sign In", style = MaterialTheme.typography.labelLarge)
        }
        Spacer(Modifier.height(16.dp))
        TextButton(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.stremio.com/register"))) }) {
            Text("No account yet? Create a free Stremio account", color = Dx.Muted)
        }
        TextButton(onClick = { stremio.continueAsGuest() }) {
            Text("Continue without an account", color = Dx.Faint)
        }
    }
}
