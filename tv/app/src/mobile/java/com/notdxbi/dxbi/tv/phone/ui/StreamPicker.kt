package com.notdxbi.dxbi.tv.phone.ui

import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.selection.selectable
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Download
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.notdxbi.dxbi.tv.Phone
import com.notdxbi.dxbi.tv.R
import com.notdxbi.dxbi.tv.phone.StreamChoices
import com.notdxbi.dxbi.tv.phone.Stremio
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import com.notdxbi.dxbi.tv.phone.StreamOption

private enum class Sort(@StringRes val label: Int) { Best(R.string.sort_best), Seeds(R.string.sort_seeds), Largest(R.string.sort_largest), Smallest(R.string.sort_smallest), Addon(R.string.sort_addon) }

/**
 * The streams for one film or episode, the way dx.bi's stream list shows them: dx.bi's pick at the
 * top (Just press Play's choice: what you chose last time, else the best that's ready), then every
 * stream with its quality, HDR, source, codec, languages, size and seeds, to filter and sort.
 */
@Composable
fun StreamPicker(
    choices: StreamChoices?,
    title: String?,
    subtitle: String?,
    onPlay: (StreamOption) -> Unit,
    modifier: Modifier = Modifier,
    bottom: Dp = 24.dp,
    /** The ⋮ menu: another app, a Chromecast, or a download */
    onPlayIn: (StreamOption, Phone.Target) -> Unit = { s, _ -> onPlay(s) },
    /** a tap downloads the stream rather than playing it ("Choose the source myself") */
    downloading: Boolean = false,
    /** For caching progress: an uncached debrid stream says "Caching 42%" and a tap adds it to the account */
    stremio: Stremio? = null,
    /** No streams: ask the addons again */
    onAgain: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var cache by remember { mutableStateOf<Map<String, Pair<String, String>>>(emptyMap()) }
    val watching = stremio != null && !downloading && choices?.items.orEmpty().any { it.pending }
    // (the services' lists change with nothing changing here: asked again every 5 seconds, as on a computer)
    LaunchedEffect(watching, choices) {
        if (!watching) { cache = emptyMap(); return@LaunchedEffect }
        while (true) {
            cache = readCache(stremio?.debrid("cache"))
            delay(5000)
        }
    }
    // Not ready yet: added to the account instead of playing the addon's "being downloaded" clip
    val tap: (StreamOption) -> Unit = { s ->
        when (cache[s.play]?.first) {
            "add" -> scope.launch { cache = readCache(stremio?.debrid("addStream", s.play)) }
            "caching" -> {}
            else -> onPlay(s)
        }
    }
    var quality by rememberSaveable { mutableStateOf<String?>(null) }
    var provider by rememberSaveable { mutableStateOf<String?>(null) }
    var sort by rememberSaveable { mutableStateOf(Sort.Best) }
    var instantOnly by rememberSaveable { mutableStateOf(false) }
    val all = choices?.items.orEmpty()
    val shown = remember(all, quality, provider, sort, instantOnly) {
        val kept = all.filter { (quality == null || it.quality == quality) && (provider == null || it.provider == provider) && (!instantOnly || it.instant) }
        when (sort) {
            Sort.Best -> kept.sortedWith(StreamOption.BEST)
            Sort.Seeds -> kept.sortedByDescending { it.seeds }
            Sort.Largest -> kept.sortedByDescending { it.size }
            Sort.Smallest -> kept.sortedBy { if (it.size > 0) it.size else Double.MAX_VALUE }
            Sort.Addon -> kept
        }
    }
    val searching = choices == null || !choices.settled

    LazyColumn(modifier, contentPadding = PaddingValues(bottom = bottom)) {
        if (title != null) item {
            Column(Modifier.padding(horizontal = Gutter, vertical = 4.dp)) {
                Text(title, style = MaterialTheme.typography.titleLarge, color = Dx.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                subtitle?.let { Text(it, color = Dx.Muted, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
        }
        // dx.bi's pick: one tap
        choices?.picked?.let { best ->
            item(key = "pick") {
                Row(
                    Modifier.padding(Gutter, 10.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Color.White).clickable { tap(best) }.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(if (downloading) Icons.Filled.Download else Icons.Filled.PlayArrow, contentDescription = null, tint = Color.Black, modifier = Modifier.size(30.dp))
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(if (downloading) R.string.download_best else if (choices.sameAsLastTime) R.string.play_same_as_last else R.string.play_best), color = Color.Black, style = MaterialTheme.typography.labelLarge)
                        Text(
                            listOf(best.label, best.provider, best.sizeText).filter { !it.isNullOrBlank() }.joinToString(" · "),
                            color = Color.Black.copy(alpha = 0.65f),
                            style = MaterialTheme.typography.bodySmall,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        if (best.filename.isNotBlank()) Text(best.filename, color = Color.Black.copy(alpha = 0.55f), style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                    if (best.instant) Icon(Icons.Filled.Bolt, contentDescription = stringResource(R.string.instant), tint = Color(0xFF2E7D32))
                }
            }
        }
        // filters, only for what this list has
        if (all.size > 1) item(key = "filters") {
            val qualities = all.map { it.quality }.distinct().sortedByDescending { q -> all.first { it.quality == q }.res }
            val providers = all.map { it.provider }.filter { it.isNotBlank() }.distinct()
            LazyRow(contentPadding = PaddingValues(horizontal = Gutter, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item { Menu(stringResource(sort.label), Sort.entries.map { it to stringResource(it.label) }) { sort = it } }
                if (qualities.size > 1) item { Menu(quality ?: stringResource(R.string.any_quality), listOf<Pair<String?, String>>(null to stringResource(R.string.any_quality)) + qualities.map { it to it }) { quality = it } }
                if (providers.size > 1) item { Menu(provider ?: stringResource(R.string.any_source), listOf<Pair<String?, String>>(null to stringResource(R.string.any_source)) + providers.map { it to it }) { provider = it } }
                if (all.any { it.instant } && all.any { !it.instant }) item {
                    Chip(stringResource(R.string.instant_only) + if (instantOnly) " ✓" else "", selected = instantOnly) { instantOnly = !instantOnly }
                }
            }
        }
        items(shown, key = { it.index }) { s -> StreamRow(s, picked = s.index == choices?.pick, cache = cache[s.play], onPlayIn = { target -> onPlayIn(s, target) }) { tap(s) } }
        if (searching) item {
            Row(Modifier.fillMaxWidth().padding(20.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(color = Dx.Accent, modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
                Text(stringResource(if (all.isEmpty()) R.string.finding_streams else R.string.more_addons_answering), color = Dx.Muted)
            }
        } else if (all.isEmpty()) item {
            Empty(stringResource(R.string.no_streams), stringResource(R.string.try_again), onAction = onAgain)
        } else if (shown.isEmpty()) item {
            Empty(stringResource(R.string.no_filter_match), stringResource(R.string.clear_filters)) { quality = null; provider = null; instantOnly = false }
        }
    }
}

@Composable
private fun Chip(label: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        Modifier.height(34.dp).clip(CircleShape).background(if (selected) Color.White else Dx.Raised).selectable(selected, role = Role.Button, onClick = onClick).padding(horizontal = 14.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, color = if (selected) Color.Black else Dx.Text, style = MaterialTheme.typography.labelMedium) }
}

@Composable
private fun <T> Menu(label: String, options: List<Pair<T, String>>, onPick: (T) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.height(34.dp).clip(CircleShape).background(Dx.Raised).clickable { open = true }.padding(start = 14.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(label, color = Dx.Text, style = MaterialTheme.typography.labelMedium)
            Icon(Icons.Filled.KeyboardArrowDown, contentDescription = null, tint = Dx.Muted, modifier = Modifier.size(18.dp))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { (value, text) -> DropdownMenuItem(text = { Text(text) }, onClick = { open = false; onPick(value) }) }
        }
    }
}

@Composable
private fun StreamRow(s: StreamOption, picked: Boolean, cache: Pair<String, String>?, onPlayIn: (Phone.Target) -> Unit, onPlay: () -> Unit) {
    var menu by remember { mutableStateOf(false) }
    Column(
        Modifier.padding(horizontal = Gutter, vertical = 4.dp).fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Dx.Surface)
            .then(if (picked) Modifier.border(1.dp, Dx.Accent, RoundedCornerShape(10.dp)) else Modifier)
            .clickable(onClick = onPlay).padding(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Tag(s.quality, strong = true)
            if (s.dv) Tag("DOLBY VISION") else if (s.hdr) Tag("HDR")
            if (s.source.isNotEmpty() && s.source != "Other") Tag(s.source.uppercase(), colour = if (s.source == "CAM") Color(0xFF8B0000) else null)
            if (s.codec.isNotEmpty()) Tag(s.codec)
            Spacer(Modifier.weight(1f))
            when {
                s.instant -> Tag(stringResource(R.string.instant).uppercase(), colour = Color(0xFF2E7D32))
                s.pending -> Tag(stringResource(R.string.not_cached).uppercase(), colour = Color(0xFF8D6E00))
                s.torrent -> Tag("TORRENT")
            }
            Box {
                Icon(
                    Icons.Filled.MoreVert,
                    contentDescription = stringResource(R.string.more_ways_to_play),
                    tint = Dx.Muted,
                    modifier = Modifier.clip(CircleShape).clickable(role = Role.Button) { menu = true }.size(44.dp).padding(11.dp),
                )
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    DropdownMenuItem(text = { Text(stringResource(R.string.play_external)) }, onClick = { menu = false; onPlayIn(Phone.Target.External) })
                    // (a torrent plays from the phone itself: a TV can't reach it)
                    if (!s.torrent) DropdownMenuItem(text = { Text(stringResource(R.string.cast_to_tv)) }, onClick = { menu = false; onPlayIn(Phone.Target.Cast) })
                    DropdownMenuItem(text = { Text(stringResource(R.string.download)) }, onClick = { menu = false; onPlayIn(Phone.Target.Download) })
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        cache?.let { (state, label) ->
            val colour = when (state) { "ready" -> Color(0xFF8EE59A); "failed" -> Dx.Accent; else -> Color(0xFFFFC400) }
            Text(label, color = colour, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, modifier = Modifier.padding(bottom = 4.dp))
        }
        if (s.filename.isNotBlank()) Text(s.filename, color = Dx.Text, style = MaterialTheme.typography.bodyMedium, maxLines = 3, overflow = TextOverflow.Ellipsis)
        Text(
            listOf(s.provider, s.site).filter { it.isNotBlank() }.distinct().joinToString(" · "),
            color = if (s.filename.isNotBlank()) Dx.Muted else Dx.Text,
            style = if (s.filename.isNotBlank()) MaterialTheme.typography.labelMedium else MaterialTheme.typography.titleSmall,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        val facts = listOfNotNull(
            s.sizeText,
            s.seeds.takeIf { it >= 0 }?.let { LocalContext.current.resources.getQuantityString(R.plurals.seeds, it, it) },
            s.langs.filterNot { it.startsWith("Not listed") }.takeIf { it.isNotEmpty() }?.joinToString(", "),
            s.addon.takeIf { it.isNotBlank() && it != s.provider },
        )
        if (facts.isNotEmpty()) Text(facts.joinToString(" · "), color = Dx.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
        if (s.lesser) Text(stringResource(R.string.lesser_stream), color = Dx.Faint, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun Tag(text: String, strong: Boolean = false, colour: Color? = null) {
    Text(
        text,
        color = if (strong) Color.Black else Color.White,
        style = MaterialTheme.typography.labelSmall,
        fontWeight = FontWeight.Black,
        modifier = Modifier.clip(RoundedCornerShape(3.dp)).background(colour ?: if (strong) Color.White else Color.White.copy(alpha = 0.16f)).padding(horizontal = 6.dp, vertical = 2.dp),
    )
}

/** phone.debrid's cache answer: { player address: { state, label } } */
private fun readCache(answer: Any?): Map<String, Pair<String, String>> {
    val o = answer as? JSONObject ?: return emptyMap()
    return o.keys().asSequence().mapNotNull { k -> o.optJSONObject(k)?.let { k to (it.optString("state") to it.optString("label")) } }.toMap()
}
