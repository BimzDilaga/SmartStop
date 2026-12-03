package com.smartstop.app

import android.app.Fragment
import android.content.Intent
import android.app.AlertDialog
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.TextWatcher
import android.view.*
import android.widget.*
import com.google.gson.JsonObject
import com.smartstop.app.network.ApiClient
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response

class ServiceFragment : Fragment() {
    private val handler = Handler(Looper.getMainLooper())
    private var busRequest: Call<JsonObject>? = null
    private var pending: Call<JsonObject>? = null

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, state: Bundle?): View =
        inflater.inflate(R.layout.fragment_service, container, false)

    override fun onViewCreated(root: View, state: Bundle?) {
        val screen = activity ?: return
        val page = arguments?.getInt("page") ?: 0
        val driver = screen.intent.getStringExtra("ROLE") == "sopir"
        val profile = page == 4
        val stops = !driver && !profile
        val title = root.findViewById<TextView>(R.id.serviceTitle)
        val status = root.findViewById<TextView>(R.id.serviceStatus)
        val filter = root.findViewById<EditText>(R.id.stopFilter)
        val list = root.findViewById<ListView>(R.id.serviceRows)
        val secondary = root.findViewById<Button>(R.id.serviceSecondary)
        val action = root.findViewById<Button>(R.id.serviceAction)
        title.text = when {
            profile -> if (driver) "Profil sopir" else "Profil penumpang"
            stops -> "Peta halte · Skema koridor"
            page == 0 -> "Halo, " + screen.intent.getStringExtra("USER_NAME")
            else -> "Jadwal tugas"
        }
        var buses = emptyList<JsonObject>()
        var busStatus = ""
        var records = emptyList<JsonObject>()
        val direction = root.findViewById<ToggleButton>(R.id.mapDirection)
        val diagram = root.findViewById<CorridorDiagram>(R.id.diagram)
        fun order(row: JsonObject): Int? {
            val suffix = row.field("id").substringAfterLast('-')
            return if (suffix == "OD") 0 else suffix.toIntOrNull()
        }
        fun render() {
            val prefix = if (direction.isChecked) "K1K-" else "K1P-"
            val route = if (stops) records.filter { it.field("id").startsWith(prefix) && order(it) != null }.sortedBy { order(it) } else records
            if (stops) diagram.setStops(route.mapNotNull(::order), direction.isChecked)
            val runningIds = buses.map { it.field("last_stop_id") }.toSet()
            diagram.busStops = route.indices.filter { route[it].field("id") in runningIds }.toSet()
            val searchable = if (stops && filter.text.isNotBlank()) route + records.filter { !it.field("id").startsWith("K1P-") && !it.field("id").startsWith("K1K-") } else route
            val visible = searchable.filter { !stops || it.field("name").contains(filter.text, true) }
            val items = visible.map { row ->
                val pair = when {
                    stops -> row.field("name") to listOf(row.field("area"), row.field("type")).filter { it.isNotEmpty() }.joinToString(" · ")
                    profile -> row.field("name") to row.field("email")
                    else -> row.field("vehicle_name") to listOf(row.field("route_name"),
                        row.field("departure_time") + "–" + row.field("arrival_time"), row.field("trip_status")).filter { it.isNotEmpty() }.joinToString(" · ")
                }
                mapOf("title" to pair.first, "detail" to pair.second)
            }
            list.adapter = SimpleAdapter(screen, items, R.layout.service_row,
                arrayOf("title", "detail"), intArrayOf(android.R.id.text1, android.R.id.text2))
            status.text = when {
                stops -> listOf("${visible.size} halte ditemukan", busStatus).filter(String::isNotBlank).joinToString("\n")
                profile -> "Informasi akun"
                visible.isEmpty() -> "Belum ada jadwal tugas hari ini"
                else -> "Armada dan tugas hari ini"
            }
            if (stops) {
                fun select(row: JsonObject) {
                    diagram.selected = route.indexOf(row)
                    val busesHere = buses.filter { it.field("last_stop_id") == row.field("id") }
                        .map { "Halte terakhir dikonfirmasi · ${it.field("name")}" }
                    AlertDialog.Builder(screen).setTitle(row.field("name"))
                        .setMessage((listOf(row.field("area"), row.field("type"), row.field("address")) + busesHere)
                            .filter(String::isNotBlank).joinToString("\n"))
                        .setPositiveButton("Tutup", null).show()
                }
                diagram.onSelect = { select(route[it]) }
                list.setOnItemClickListener { _, _, position, _ -> select(visible[position]) }
            }
        }
        direction.setOnCheckedChangeListener { _, _ -> diagram.selected = -1; render() }
        fun login() {
            ApiClient.cookieJar.clear()
            startActivity(Intent(screen, LoginActivity::class.java))
            screen.finish()
        }
        fun pollBuses() {
            val call = ApiClient.api.getBusPositions()
            busRequest = call
            call.enqueue(object : Callback<JsonObject> {
                private fun update(response: Response<JsonObject>?) {
                    if (call.isCanceled || view !== root || busRequest !== call) return
                    if (response?.code() == 401) { login(); return }
                    val data = response?.body()?.get("data")
                    buses = if (data?.isJsonArray == true) data.asJsonArray.filter { it.isJsonObject }
                        .map { it.asJsonObject }.filter { it.field("trip_status") == "Berjalan" } else emptyList()
                    busStatus = when {
                        data?.isJsonArray != true -> "Posisi bus belum dapat dimuat"
                        buses.isEmpty() -> "Belum ada perjalanan aktif"
                        else -> "Titik hijau menandai halte terakhir yang dikonfirmasi"
                    }
                    render()
                    handler.postDelayed({ pollBuses() }, 15_000)
                }
                override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) = update(response)
                override fun onFailure(call: Call<JsonObject>, t: Throwable) = update(null)
            })
        }
                fun request(logout: Boolean = false) {
            val api = ApiClient.api
            val call = when {
                logout -> api.logout()
                profile -> api.getProfile()
                stops -> api.getStops()
                else -> api.getDriverSchedule()
            }
            pending = call
            action.isEnabled = false
            status.text = if (logout) "Keluar dari akun…" else "Memuat data…"
            fun failed(message: String) {
                status.text = message
                action.visibility = View.VISIBLE
                action.isEnabled = true
                action.text = "Coba lagi"
                action.setOnClickListener { request(logout) }
            }
            call.enqueue(object : Callback<JsonObject> {
                override fun onFailure(call: Call<JsonObject>, t: Throwable) {
                    if (!call.isCanceled && view === root) failed("Server belum dapat dijangkau")
                }
                override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                    if (call.isCanceled || view !== root) return
                    if (response.code() == 401 || (logout && response.isSuccessful)) { login(); return }
                    if (!response.isSuccessful) { failed("Permintaan gagal (${response.code()})"); return }
                    val data = response.body()?.get("data")
                    records = when {
                        profile && data?.isJsonObject == true -> listOf(data.asJsonObject)
                        !profile && data?.isJsonArray == true -> data.asJsonArray.filter { it.isJsonObject }.map { it.asJsonObject }
                        else -> { failed("Format data tidak sesuai"); return }
                    }
                    render()
                    if (driver && !profile) {
                        list.setOnItemClickListener { _, _, position, _ ->
                            openWork("inspection", records[position].field("id"))
                        }
                    }
                    if (profile && !driver) {
                        secondary.visibility = View.VISIBLE
                        secondary.text = "Verifikasi pelajar atau mahasiswa"
                        secondary.setOnClickListener { openWork("verification") }
                    }
                    if (profile) {
                        action.visibility = View.VISIBLE
                        action.isEnabled = true
                        action.text = "Keluar akun"
                        action.setOnClickListener { request(true) }
                    } else action.visibility = View.GONE
                    if (stops) {
                        filter.visibility = View.VISIBLE
                        direction.visibility = View.VISIBLE
                        diagram.visibility = View.VISIBLE
                        pollBuses()
                    }
                }
            })
        }
        if (stops) filter.addTextChangedListener(object : TextWatcher {
            override fun afterTextChanged(s: Editable?) { if (records.isNotEmpty()) render() }
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
        })
        request()
    }

    private fun openWork(mode: String, id: String = "") {
        val work = WorkFragment().apply {
            arguments = Bundle().apply { putString("mode", mode); putString("id", id) }
        }
        fragmentManager.beginTransaction().replace(R.id.fragmentContainer, work).addToBackStack(null).commit()
    }

    private fun JsonObject.field(key: String) = get(key)?.takeIf { it.isJsonPrimitive }?.asString.orEmpty()

    override fun onDestroyView() {
        handler.removeCallbacksAndMessages(null)
        busRequest?.cancel()
        busRequest = null
        pending?.cancel()
        super.onDestroyView()
    }
}
