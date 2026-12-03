package com.smartstop.app

import android.app.Dialog
import android.app.Fragment
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.TextWatcher
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.*
import com.google.gson.JsonObject
import com.smartstop.app.network.ApiClient
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response

class PassengerStopsFragment : Fragment() {
    private data class Stop(val id: String, val name: String, val index: Int)
    private data class Route(val id: String, val name: String, val direction: String, val stops: List<Stop>)
    private var routes = emptyList<Route>()
    private var details = emptyMap<String, JsonObject>()
    private var buses = emptyList<JsonObject>()
    private var routeId: String? = null
    private var selectedId: String? = null
    private var selectedBusId: String? = null
    private var query = ""
    private var isMap = false
    private var sheet: Dialog? = null
    private val calls = mutableListOf<Call<JsonObject>>()
    private var busCall: Call<JsonObject>? = null
    private val handler = Handler(Looper.getMainLooper())
    private val refresh = Runnable { loadBuses() }
    private var busMessage = ""
    private lateinit var adapter: BaseAdapter
    private val route get() = routes.firstOrNull { it.id == routeId }
    private val visibleStops get() = route?.stops.orEmpty().filter { it.name.contains(query, true) }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, state: Bundle?): View =
        inflater.inflate(R.layout.fragment_passenger_stops, container, false)

    override fun onViewCreated(root: View, state: Bundle?) {
        isMap = arguments?.getBoolean("map") == true
        routeId = state?.getString("route") ?: routeId
        selectedId = state?.getString("stop") ?: selectedId
        root.findViewById<TextView>(R.id.stopsTitle).text =
            if (isMap) "Cari Halte" else "Koridor 1 & Topologi Jalur"
        root.findViewById<View>(R.id.stopsMap).visibility = if (isMap) View.VISIBLE else View.GONE
        root.findViewById<View>(R.id.stopsTimeline).visibility = if (isMap) View.GONE else View.VISIBLE
        root.findViewById<View>(R.id.stopsSchedule).visibility = if (isMap) View.GONE else View.VISIBLE
        if (isMap) {
            root.findViewById<View>(R.id.stopsHeader).setBackgroundResource(R.drawable.bg_passenger_header)
            root.findViewById<View>(R.id.tabOutbound).setBackgroundResource(R.drawable.bg_map_segment)
            root.findViewById<View>(R.id.tabInbound).setBackgroundResource(R.drawable.bg_map_segment)
            val tabs = root.findViewById<View>(R.id.directionTabs)
            (tabs.parent as ViewGroup).removeView(tabs)
            val padding = dp(16)
            (root as LinearLayout).addView(tabs, 1, LinearLayout.LayoutParams(-1, dp(48)).apply {
                setMargins(padding, padding, padding, 0)
            })
        }
        adapter = object : BaseAdapter() {
            override fun getCount() = visibleStops.size
            override fun getItem(position: Int) = visibleStops[position]
            override fun getItemId(position: Int) = position.toLong()
            override fun getView(position: Int, recycled: View?, parent: ViewGroup): View {
                val row = recycled ?: LayoutInflater.from(activity).inflate(R.layout.row_timeline_stop, parent, false)
                val stop = getItem(position)
                row.findViewById<TextView>(R.id.timelineName).text =
                    if (stop.index == 0) "● ${stop.name}" else "${stop.index}. ${stop.name}"
                row.findViewById<TextView>(R.id.timelineAddress).text = stopDetail(stop)
                val here = buses.filter { it.field("last_stop_id") == stop.id }
                row.findViewById<TextView>(R.id.timelineBus).apply {
                    visibility = if (here.isEmpty()) View.GONE else View.VISIBLE
                    text = here.joinToString(" · ") { it.field("name") } + " · Halte terakhir"
                }
                row.findViewById<View>(R.id.timelineCard).setBackgroundResource(
                    if (here.isNotEmpty()) R.drawable.bg_role_selected else R.drawable.bg_dashboard_card)
                return row
            }
        }
        root.findViewById<ListView>(R.id.stopsTimeline).apply {
            adapter = this@PassengerStopsFragment.adapter
            setOnItemClickListener { _, _, position, _ -> showDetails(visibleStops[position]) }
        }
        root.findViewById<View>(R.id.tabOutbound).setOnClickListener { selectDirection("Pergi") }
        root.findViewById<View>(R.id.tabInbound).setOnClickListener { selectDirection("Pulang") }
        root.findViewById<EditText>(R.id.stopsSearch).addTextChangedListener(object : TextWatcher {
            override fun afterTextChanged(text: Editable?) {
                query = text.toString().trim()
                if (isMap && query.isNotBlank()) selectedId = visibleStops.firstOrNull()?.id
                render()
            }
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
        })
        root.findViewById<View>(R.id.stopsRetry).setOnClickListener { load() }
        root.findViewById<View>(R.id.stopsSchedule).setOnClickListener {
            (activity as? PassengerActivity)?.openWorkPage("schedules")
        }
        root.findViewById<View>(R.id.browseStops).setOnClickListener { chooseStop() }
        root.findViewById<View>(R.id.stopDetails).setOnClickListener {
            route?.stops?.firstOrNull { it.id == selectedId }?.let(::showDetails)
        }
        root.findViewById<CorridorDiagram>(R.id.stopsDiagram).onSelect = { index ->
            route?.stops?.getOrNull(index)?.let {
                selectedId = it.id
                renderSelection()
                animateSelection()
            }
        }
        root.findViewById<View>(R.id.selectedStopCard).addOnLayoutChangeListener { card, _, _, _, _, _, _, _, _ ->
            root.findViewById<CorridorDiagram>(R.id.stopsDiagram).bottomOverlay = card.height + dp(24)
        }
        load()
    }

    private fun load() {
        val root = view ?: return
        calls.forEach { it.cancel() }
        calls.clear()
        root.findViewById<TextView>(R.id.stopsStatus).text = "Halte sedang dimuat…"
        request(ApiClient.api.corridors()) { body ->
            routes = body.rows().map { row ->
                Route(row.field("id"), row.field("name"), row.field("direction"),
                    row.rows("stops").mapIndexed { index, stop -> Stop(stop.field("id"), stop.field("name"), index) })
            }
            if (routes.none { it.id == routeId }) routeId = routes.firstOrNull()?.id
            render()
        }
        request(ApiClient.api.getStops()) { body ->
            details = body.rows().associateBy { it.field("id") }
            render()
        }
        loadBuses()
    }

    private fun request(call: Call<JsonObject>, success: (JsonObject) -> Unit) {
        val root = view ?: return
        calls.add(call)
        call.enqueue(object : Callback<JsonObject> {
            override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                calls.remove(call)
                if (call.isCanceled || view !== root) return
                val body = response.body()
                if (response.isSuccessful && body?.get("data")?.isJsonArray == true) success(body)
                else root.findViewById<TextView>(R.id.stopsStatus).text = "Halte gagal dimuat (${response.code()}). Ketuk Muat ulang."
            }
            override fun onFailure(call: Call<JsonObject>, t: Throwable) {
                calls.remove(call)
                if (!call.isCanceled && view === root)
                    root.findViewById<TextView>(R.id.stopsStatus).text = "Koneksi gagal. Ketuk Muat ulang."
            }
        })
    }

    private fun loadBuses() {
        handler.removeCallbacks(refresh)
        if (busCall != null || !isResumed) return
        val root = view ?: return
        val call = ApiClient.api.getBusPositions()
        busCall = call
        call.enqueue(object : Callback<JsonObject> {
            override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                if (call.isCanceled || view !== root || busCall !== call) return
                busCall = null
                if (response.code() == 401) {
                    val screen = activity ?: return
                    ApiClient.cookieJar.clear()
                    startActivity(Intent(screen, LoginActivity::class.java))
                    screen.finish()
                    return
                }
                if (response.isSuccessful && response.body()?.get("data")?.isJsonArray == true) {
                    buses = response.body()!!.rows().filter { it.field("trip_status") == "Berjalan" }
                    busMessage = if (buses.isEmpty()) "Belum ada perjalanan aktif" else "Halte terakhir dikonfirmasi sopir"
                } else {
                    buses = emptyList()
                    busMessage = "Posisi bus gagal dimuat"
                }
                render()
                if (isResumed) handler.postDelayed(refresh, 15_000)
            }
            override fun onFailure(call: Call<JsonObject>, t: Throwable) {
                if (call.isCanceled || view !== root || busCall !== call) return
                busCall = null
                buses = emptyList()
                busMessage = "Posisi bus gagal dimuat"
                render()
                if (isResumed) handler.postDelayed(refresh, 15_000)
            }
        })
    }

    private fun selectDirection(direction: String) {
        val selected = routes.firstOrNull { it.direction == direction } ?: return
        if (routeId == selected.id) return
        routeId = selected.id
        selectedId = null
        selectedBusId = null
        render()
        view?.findViewById<ListView>(R.id.stopsTimeline)?.setSelection(0)
    }

    private fun render() {
        val root = view ?: return
        val current = route
        for ((id, direction) in listOf(R.id.tabOutbound to "Pergi", R.id.tabInbound to "Pulang")) {
            val count = routes.firstOrNull { it.direction == direction }?.stops?.size
            root.findViewById<TextView>(id).apply {
                text = "Arah $direction" + (count?.let { " ($it)" } ?: "")
                isSelected = current?.direction == direction
                setTextColor(Color.parseColor(when {
                    isSelected && isMap -> "#FFFFFF"
                    isSelected -> "#2050D8"
                    else -> "#526785"
                }))
            }
        }
        root.findViewById<TextView>(R.id.stopsStatus).text = when {
            routes.isEmpty() -> "Koridor aktif belum tersedia"
            visibleStops.isEmpty() -> "Halte tidak ditemukan"
            else -> "${visibleStops.size} halte" + if (busMessage.isBlank()) "" else " · $busMessage"
        }
        adapter.notifyDataSetChanged()
        if (!isMap) return
        root.findViewById<CorridorDiagram>(R.id.stopsDiagram).apply {
            setStops(current?.stops.orEmpty().map { it.index }, current?.direction == "Pulang")
            stopNames = current?.stops.orEmpty().map { it.name }
            busMarkers = current?.stops.orEmpty().mapNotNull { stop ->
                val names = buses.filter { it.field("last_stop_id") == stop.id }.map { it.field("name") }
                if (names.isEmpty()) null else stop.index to names.joinToString(" · ")
            }.toMap()
        }
        val busContainer = root.findViewById<LinearLayout>(R.id.stopsBuses)
        busContainer.removeAllViews()
        val routeStopIds = current?.stops.orEmpty().map { it.id }.toSet()
        val activeBuses = buses.filter { it.field("last_stop_id") in routeStopIds }
        root.findViewById<View>(R.id.stopsBusScroll).visibility = if (activeBuses.isEmpty()) View.GONE else View.VISIBLE
        activeBuses.forEach { bus ->
            val chip = LayoutInflater.from(activity).inflate(R.layout.stop_bus_chip, busContainer, false) as TextView
            chip.text = bus.field("name")
            chip.isSelected = bus.field("id") == selectedBusId
            chip.setOnClickListener {
                selectedBusId = bus.field("id")
                selectedId = bus.field("last_stop_id")
                render()
            }
            busContainer.addView(chip)
        }
        if (current?.stops?.none { it.id == selectedId } != false) selectedId = visibleStops.firstOrNull()?.id
        renderSelection()
    }

    private fun renderSelection() {
        val root = view ?: return
        val selected = route?.stops?.firstOrNull { it.id == selectedId }
        root.findViewById<View>(R.id.selectedStopCard).visibility = if (selected == null) View.GONE else View.VISIBLE
        root.findViewById<CorridorDiagram>(R.id.stopsDiagram).selected = selected?.index ?: -1
        root.findViewById<TextView>(R.id.selectedStopName).text = selected?.name.orEmpty()
        root.findViewById<TextView>(R.id.selectedStopDetail).text = selected?.let(::stopDetail).orEmpty()
    }

    private fun stopDetail(stop: Stop): String {
        val data = details[stop.id]
        val address = data?.field("address").orEmpty()
        if (address.isNotBlank()) return address
        return listOf(data?.field("area").orEmpty(), data?.field("type").orEmpty()).filter { it.isNotBlank() }
            .joinToString(" · ").ifBlank { "Halte ${stop.index + 1} · Arah ${route?.direction.orEmpty()}" }
    }

    private fun chooseStop() {
        val screen = activity ?: return
        sheet?.dismiss()
        sheet = StopPicker.show(screen, "Pilih halte", route?.name.orEmpty(),
            route?.stops.orEmpty().map { StopOption(it.id, it.name, stopDetail(it)) }, selectedId) {
            view?.findViewById<EditText>(R.id.stopsSearch)?.setText("")
            selectedId = it.id
            renderSelection()
            animateSelection()
        }
    }

    private fun animateSelection() {
        view?.findViewById<View>(R.id.selectedStopCard)?.apply {
            alpha = 0.6f
            animate().alpha(1f).setDuration(160).start()
        }
    }

    private fun showDetails(stop: Stop) {
        val screen = activity ?: return
        val here = buses.filter { it.field("last_stop_id") == stop.id }.joinToString(" · ") { it.field("name") }
        sheet?.dismiss()
        sheet = StopPicker.show(screen, "Detail halte", route?.name.orEmpty(),
            listOf(StopOption(stop.id, stop.name,
                listOf(stopDetail(stop), "Arah ${route?.direction.orEmpty()} · Titik ${stop.index + 1}",
                    here.takeIf { it.isNotBlank() }?.let { "Halte terakhir dikonfirmasi · $it" }.orEmpty())
                    .filter { it.isNotBlank() }.joinToString("\n"))), selectable = false)
    }

    override fun onResume() { super.onResume(); loadBuses() }
    override fun onPause() {
        handler.removeCallbacks(refresh)
        busCall?.cancel()
        busCall = null
        super.onPause()
    }
    override fun onSaveInstanceState(out: Bundle) {
        out.putString("route", routeId)
        out.putString("stop", selectedId)
        super.onSaveInstanceState(out)
    }
    override fun onDestroyView() {
        handler.removeCallbacks(refresh)
        calls.forEach { it.cancel() }
        calls.clear()
        sheet?.dismiss()
        sheet = null
        super.onDestroyView()
    }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    private fun JsonObject.field(key: String) = get(key)?.takeIf { it.isJsonPrimitive }?.asString.orEmpty()
    private fun JsonObject.rows(key: String = "data") = get(key)?.takeIf { it.isJsonArray }?.asJsonArray
        ?.filter { it.isJsonObject }?.map { it.asJsonObject }.orEmpty()
}
