package com.smartstop.app.passenger

import android.app.Fragment
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.*
import com.google.gson.JsonObject
import com.smartstop.app.PassengerActivity
import com.smartstop.app.LoginActivity
import com.smartstop.app.StopOption
import com.smartstop.app.StopPicker
import com.smartstop.app.R
import com.smartstop.app.network.ApiClient
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response
import java.text.NumberFormat
import java.util.Locale

class PassengerHomeFragment : Fragment() {

    private val busButtons = mutableListOf<TextView>()
    private val handler = Handler(Looper.getMainLooper())
    private var busCall: Call<JsonObject>? = null
    private var buses = emptyList<JsonObject>()
    private var selectedBusId: String? = null
    private var busDataFresh = false
    private val refreshBus = object : Runnable {
        override fun run() {
            view?.let { loadBuses(it) }
            handler.postDelayed(this, 15_000L)
        }
    }
    private var fareCall: Call<JsonObject>? = null
    private var stopCall: Call<JsonObject>? = null
    private var routeCall: Call<JsonObject>? = null
    private data class Stop(val id: String, val name: String)
    private var stops = emptyList<Stop>()
    private var originId: String? = null
    private var destinationId: String? = null
    private var stopDialog: android.app.Dialog? = null

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        return inflater.inflate(R.layout.fragment_passenger_home, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        originId = savedInstanceState?.getString("origin") ?: originId
        destinationId = savedInstanceState?.getString("destination") ?: destinationId
        val ctx = activity ?: return
        val name = ctx.intent.getStringExtra("USER_NAME") ?: "Penumpang"
        view.findViewById<TextView>(R.id.tvPassengerName).text = "Halo, $name"

        view.findViewById<LinearLayout>(R.id.busListContainer).removeAllViews()
        busButtons.clear()
        view.findViewById<TextView>(R.id.tvBusName).text = "Armada SmartStop"
        view.findViewById<TextView>(R.id.tvTrackingStatus).text = "Memuat armada..."

        val origin = view.findViewById<TextView>(R.id.spOrigin)
        val destination = view.findViewById<TextView>(R.id.spDestination)
        val search = view.findViewById<Button>(R.id.btnSearchRoute)
        search.isEnabled = false
        setStopOptions(origin, destination, listOf("Memuat data halte..."))

        search.setOnClickListener {
            val from = stops.firstOrNull { it.id == originId } ?: return@setOnClickListener
            val to = stops.firstOrNull { it.id == destinationId } ?: return@setOnClickListener
            if (from.id == to.id) {
                Toast.makeText(ctx, "Halte asal dan tujuan harus berbeda", Toast.LENGTH_SHORT).show()
            } else {
                searchRoute(view, from, to, search)
            }
        }
        view.findViewById<Button>(R.id.btnViewMap).setOnClickListener {
            (activity as? PassengerActivity)?.openPage(1)
        }
        loadFares(view)
        loadStops(view, origin, destination, search)
    }

    private fun searchRoute(root: View, from: Stop, to: Stop, button: Button) {
        button.isEnabled = false
        button.text = "Mencari rute..."
        routeCall?.cancel()
        val call = ApiClient.api.searchRoute(from.id, to.id)
        routeCall = call
        call.enqueue(object : Callback<JsonObject> {
            override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                if (call.isCanceled || this@PassengerHomeFragment.view !== root) return
                button.isEnabled = true
                button.text = "Cari Rute"
                val ctx = activity ?: return
                if (!response.isSuccessful) {
                    Toast.makeText(ctx, "Gagal mencari rute (${response.code()})", Toast.LENGTH_LONG).show()
                    return
                }
                val routes = rowsOf(response.body())
                if (routes.isEmpty()) {
                    stopDialog?.dismiss()
                    stopDialog = StopPicker.show(ctx, "Rute belum tersedia",
                        "Hasil pencarian rute", listOf(StopOption("",
                            "${from.name} → ${to.name}",
                            "Tidak ada rute aktif langsung dari ${from.name} ke ${to.name}.")),
                        selectable = false, countLabel = "rute")
                    return
                }
                if (routes.size == 1) {
                    showRouteDetails(routes.first())
                } else {
                    stopDialog?.dismiss()
                    stopDialog = StopPicker.show(ctx, "Pilih rute", "Rute yang tersedia untuk perjalananmu",
                        routes.mapIndexed { index, route ->
                            StopOption(index.toString(), stringOf(route, "name") ?: "Rute",
                                "Arah ${stringOf(route, "direction") ?: "-"}")
                        }, countLabel = "rute"
                    ) { selected -> showRouteDetails(routes[selected.id.toInt()]) }
                }
            }
            override fun onFailure(call: Call<JsonObject>, t: Throwable) {
                if (call.isCanceled || this@PassengerHomeFragment.view !== root) return
                button.isEnabled = true
                button.text = "Cari Rute"
                val ctx = activity ?: return
                Toast.makeText(ctx, "Gagal terhubung ke server", Toast.LENGTH_LONG).show()
            }
        })
    }

    private fun showRouteDetails(route: JsonObject) {
        val ctx = activity ?: return
        val name = stringOf(route, "name") ?: "Rute"
        val direction = stringOf(route, "direction") ?: "-"
        val data = route.get("stops")
        val names = if (data != null && data.isJsonArray) {
            data.asJsonArray.filter { it.isJsonObject }.mapNotNull { stringOf(it.asJsonObject, "name") }
        } else emptyList()
        stopDialog?.dismiss()
        stopDialog = StopPicker.show(ctx, name, "Arah $direction · ${names.size} halte",
            names.mapIndexed { index, stop ->
                StopOption(index.toString(), stop, when (index) {
                    0 -> "Halte asal"
                    names.lastIndex -> "Halte tujuan"
                    else -> "Halte singgah"
                })
            }, selectable = false)
    }
    private fun loadFares(root: View) {
        val fare = root.findViewById<TextView>(R.id.tvFare)
        fare.text = "Tarif Resmi Koridor 1\nMemuat informasi tarif..."
        val call = ApiClient.api.getFares()
        fareCall = call
        call.enqueue(object : Callback<JsonObject> {
            override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                if (this@PassengerHomeFragment.view !== root) return
                if (!response.isSuccessful) {
                    fare.text = "Tarif Resmi Koridor 1\nGagal memuat tarif (${response.code()})"
                    return
                }
                val labels = mapOf("umum" to "Umum", "pelajar" to "Pelajar", "mahasiswa" to "Mahasiswa")
                val format = NumberFormat.getIntegerInstance(Locale("id", "ID"))
                val rows = rowsOf(response.body())
                val amounts = rows.mapNotNull { row ->
                    val category = stringOf(row, "category") ?: return@mapNotNull null
                    val nominal = stringOf(row, "nominal")?.toBigDecimalOrNull() ?: return@mapNotNull null
                    category to nominal
                }.toMap()
                val text = labels.mapNotNull { (key, label) ->
                    amounts[key]?.let { "$label Rp ${format.format(it)}" }
                }.joinToString(" · ")
                fare.text = "Tarif Resmi Koridor 1\n" + text.ifBlank { "Tarif belum tersedia" }
            }
            override fun onFailure(call: Call<JsonObject>, t: Throwable) {
                if (call.isCanceled || this@PassengerHomeFragment.view !== root) return
                fare.text = "Tarif Resmi Koridor 1\nGagal terhubung ke server"
            }
        })
    }

    private fun loadStops(root: View, origin: TextView, destination: TextView, search: Button) {
        val call = ApiClient.api.getStops()
        stopCall = call
        call.enqueue(object : Callback<JsonObject> {
            override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                if (this@PassengerHomeFragment.view !== root) return
                if (!response.isSuccessful) {
                    setStopOptions(origin, destination, listOf("Gagal memuat halte (${response.code()})"))
                    return
                }
                stops = rowsOf(response.body()).mapNotNull { row ->
                    val id = stringOf(row, "id") ?: return@mapNotNull null
                    val name = stringOf(row, "name") ?: return@mapNotNull null
                    Stop(id, name)
                }
                if (stops.isEmpty()) {
                    setStopOptions(origin, destination, listOf("Belum ada data halte"))
                    return
                }
                originId = stops.firstOrNull { it.id == originId }?.id
                    ?: stops.firstOrNull { it.id == "K1P-OD" }?.id ?: stops.first().id
                destinationId = stops.firstOrNull { it.id == destinationId }?.id
                    ?: stops.firstOrNull { it.id == "K1P-23" }?.id ?: stops.last().id
                fun updateLabels() {
                    origin.text = stops.firstOrNull { it.id == originId }?.name
                    destination.text = stops.firstOrNull { it.id == destinationId }?.name
                }
                fun choose(field: TextView, isOrigin: Boolean) {
                    field.setOnClickListener {
                        stopDialog?.dismiss()
                        val options = stops.map { stop ->
                            val direction = when {
                                stop.id.startsWith("K1P-") -> "Arah pergi"
                                stop.id.startsWith("K1K-") -> "Arah pulang"
                                else -> "Halte"
                            }
                            StopOption(stop.id, stop.name, direction)
                        }
                        stopDialog = StopPicker.show(root.context,
                            if (isOrigin) "Pilih halte asal" else "Pilih halte tujuan",
                            "Cari nama halte dan pilih arah perjalanan.",
                            options, if (isOrigin) originId else destinationId
                        ) { selected ->
                            if (isOrigin) originId = selected.id else destinationId = selected.id
                            updateLabels()
                        }
                    }
                }
                updateLabels()
                choose(origin, true)
                choose(destination, false)
                origin.isEnabled = true
                destination.isEnabled = true
                search.isEnabled = stops.size > 1
            }
            override fun onFailure(call: Call<JsonObject>, t: Throwable) {
                if (call.isCanceled || this@PassengerHomeFragment.view !== root) return
                setStopOptions(origin, destination, listOf("Gagal terhubung ke server"))
            }
        })
    }

    private fun setStopOptions(origin: TextView, destination: TextView, names: List<String>) {
        origin.text = names.firstOrNull().orEmpty()
        destination.text = names.firstOrNull().orEmpty()
        origin.isEnabled = false
        destination.isEnabled = false
    }
    private fun rowsOf(body: JsonObject?): List<JsonObject> {
        val data = body?.get("data") ?: return emptyList()
        if (!data.isJsonArray) return emptyList()
        return data.asJsonArray.filter { it.isJsonObject }.map { it.asJsonObject }
    }

    private fun stringOf(row: JsonObject, key: String): String? {
        val value = row.get(key) ?: return null
        return if (value.isJsonPrimitive) value.asString else null
    }

    override fun onResume() {
        super.onResume()
        handler.removeCallbacks(refreshBus)
        handler.post(refreshBus)
    }

    override fun onPause() {
        handler.removeCallbacks(refreshBus)
        busCall?.cancel()
        busCall = null
        super.onPause()
    }

    private fun loadBuses(root: View) {
        if (busCall != null) return
        val call = ApiClient.api.getBusPositions()
        busCall = call
        call.enqueue(object : Callback<JsonObject> {
            override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                if (call.isCanceled || busCall !== call || this@PassengerHomeFragment.view !== root) return
                busCall = null
                if (response.code() == 401) {
                    val screen = activity ?: return
                    handler.removeCallbacks(refreshBus)
                    ApiClient.cookieJar.clear()
                    Toast.makeText(screen, "Sesi berakhir. Silakan masuk kembali.", Toast.LENGTH_LONG).show()
                    startActivity(Intent(screen, LoginActivity::class.java))
                    screen.finish()
                    return
                }
                if (!response.isSuccessful) {
                    showBusError(root, "Gagal memuat armada (${response.code()})")
                    return
                }
                if (response.body()?.get("data")?.isJsonArray != true) {
                    showBusError(root, "Format data armada tidak sesuai")
                    return
                }
                val updated = rowsOf(response.body()).filter { stringOf(it, "id") != null }
                val oldKeys = buses.map { stringOf(it, "id") to stringOf(it, "name") }
                val newKeys = updated.map { stringOf(it, "id") to stringOf(it, "name") }
                buses = updated
                busDataFresh = true
                if (buses.none { stringOf(it, "id") == selectedBusId }) {
                    selectedBusId = buses.firstOrNull()?.let { stringOf(it, "id") }
                }
                if (oldKeys != newKeys || busButtons.size != buses.size) renderBusButtons(root)
                root.findViewById<TextView>(R.id.tvTrackingStatus).text =
                    if (buses.isEmpty()) "Belum ada armada" else "Data diperbarui setiap 15 detik"
                renderBus(root)
            }
            override fun onFailure(call: Call<JsonObject>, t: Throwable) {
                if (call.isCanceled || busCall !== call || this@PassengerHomeFragment.view !== root) return
                busCall = null
                showBusError(root, "Gagal terhubung ke server")
            }
        })
    }

    private fun showBusError(root: View, message: String) {
        busDataFresh = false
        root.findViewById<TextView>(R.id.tvTrackingStatus).text = message
        root.findViewById<TextView>(R.id.tvBusUpdated).text =
            if (buses.isEmpty()) "Belum ada data posisi bus" else "Menampilkan data terakhir yang diterima"
    }

    private fun renderBusButtons(root: View) {
        val ctx = activity ?: return
        val list = root.findViewById<LinearLayout>(R.id.busListContainer)
        list.removeAllViews()
        busButtons.clear()
        buses.forEach { bus ->
            val id = stringOf(bus, "id") ?: return@forEach
            val button = TextView(ctx).apply {
                text = stringOf(bus, "name") ?: id
                textSize = 12f
                gravity = Gravity.CENTER
                setPadding(dp(14), 0, dp(14), 0)
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(40)).apply {
                    marginEnd = dp(8)
                }
                setOnClickListener {
                    selectedBusId = id
                    renderBus(root)
                }
            }
            busButtons.add(button)
            list.addView(button)
        }
    }

    private fun renderBus(root: View) {
        busButtons.forEachIndexed { index, button ->
            val selected = buses.getOrNull(index)?.let { stringOf(it, "id") } == selectedBusId
            button.background = GradientDrawable().apply {
                cornerRadius = dp(8).toFloat()
                setColor(Color.parseColor(if (selected) "#204BD8" else "#EDF2F7"))
            }
            button.setTextColor(Color.parseColor(if (selected) "#FFFFFF" else "#64748B"))
            button.setTypeface(null, if (selected) Typeface.BOLD else Typeface.NORMAL)
        }
        val bus = buses.firstOrNull { stringOf(it, "id") == selectedBusId }
        val name = root.findViewById<TextView>(R.id.tvBusName)
        val position = root.findViewById<TextView>(R.id.tvBusPosition)
        val updated = root.findViewById<TextView>(R.id.tvBusUpdated)
        val next = root.findViewById<TextView>(R.id.tvNextStop)
        if (bus == null) {
            name.text = "Armada belum tersedia"
            position.text = "Posisi belum tersedia"
            updated.text = "Belum ada data armada"
            next.text = "-"
            return
        }
        val status = stringOf(bus, "status") ?: "Tidak diketahui"
        val running = stringOf(bus, "trip_status") == "Berjalan"
        name.text = "${stringOf(bus, "name") ?: "Bus"} — $status"
        position.text = if (running) {
            stringOf(bus, "last_stop_name") ?: "Halte terakhir belum tersedia"
        } else "Tidak ada perjalanan aktif"
        updated.text = if (running) {
            "Halte terakhir dikonfirmasi sopir · ${stringOf(bus, "route_name") ?: "Rute belum tersedia"}"
        } else "Menunggu perjalanan dimulai"
        next.text = if (running) stringOf(bus, "next_stop_name") ?: "-" else "-"
        if (!busDataFresh) updated.text = "Data terakhir belum terverifikasi ulang"
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    override fun onSaveInstanceState(out: Bundle) {
        out.putString("origin", originId)
        out.putString("destination", destinationId)
        super.onSaveInstanceState(out)
    }

    override fun onDestroyView() {
        handler.removeCallbacks(refreshBus)
        busCall?.cancel()
        busCall = null
        buses = emptyList()
        fareCall?.cancel()
        stopCall?.cancel()
        routeCall?.cancel()
        busButtons.clear()
        stopDialog?.dismiss()
        stopDialog = null
        stops = emptyList()
        super.onDestroyView()
    }
}
