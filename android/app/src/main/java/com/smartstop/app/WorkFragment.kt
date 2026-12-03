package com.smartstop.app

import android.app.Activity
import android.app.AlertDialog
import android.app.Fragment
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.InputFilter
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.*
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.smartstop.app.network.ApiClient
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response

class WorkFragment : Fragment() {
    private val api get() = ApiClient.api
    private lateinit var status: TextView
    private lateinit var rows: ListView
    private lateinit var primary: Button
    private lateinit var secondary: Button
    private var pending: Call<JsonObject>? = null

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, state: Bundle?): View =
        inflater.inflate(R.layout.fragment_service, container, false)

    override fun onViewCreated(root: View, state: Bundle?) {
        status = root.findViewById(R.id.serviceStatus)
        rows = root.findViewById(R.id.serviceRows)
        primary = root.findViewById(R.id.serviceAction)
        secondary = root.findViewById(R.id.serviceSecondary)
        val mode = arguments?.getString("mode")
        root.findViewById<TextView>(R.id.serviceTitle).text = when (mode) {
            "trips" -> "Perjalanan sopir"
            "inspection" -> "Pemeriksaan bus"
            "reports" -> if (activity?.intent?.getStringExtra("ROLE") == "sopir") "Lapor kendala" else "Lapor masalah"
            "verification" -> "Verifikasi pendidikan"
            "schedules" -> "Jadwal perjalanan"
            else -> "Koridor & urutan halte"
        }
        when (mode) {
            "trips" -> trips()
            "inspection" -> inspection(arguments?.getString("id").orEmpty())
            "reports" -> reports()
            "verification" -> verifications()
            "schedules" -> schedules()
            else -> corridors()
        }
    }

    private fun button(control: Button, label: String, action: () -> Unit) {
        control.visibility = View.VISIBLE
        control.text = label
        control.setOnClickListener { action() }
    }

    private fun showRows(items: List<Pair<String, String>>, select: ((Int) -> Unit)? = null) {
        val screen = activity ?: return
        rows.adapter = SimpleAdapter(screen, items.map { mapOf("title" to it.first, "detail" to it.second) },
            R.layout.service_row, arrayOf("title", "detail"), intArrayOf(android.R.id.text1, android.R.id.text2))
        rows.onItemClickListener = select?.let { listener ->
            AdapterView.OnItemClickListener { _, _, position, _ -> listener(position) }
        }
    }

    private fun send(call: Call<JsonObject>, onSuccess: (JsonObject) -> Unit) {
        if (pending != null) return
        pending = call
        val oldStatus = status.text
        status.text = "Memuat data…"
        primary.isEnabled = false
        secondary.isEnabled = false
        call.enqueue(object : Callback<JsonObject> {
            private fun ready(call: Call<JsonObject>): Boolean {
                if (pending !== call || call.isCanceled || view == null) return false
                pending = null
                primary.isEnabled = true
                secondary.isEnabled = true
                return true
            }
            override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                if (!ready(call)) return
                val screen = activity ?: return
                if (response.code() == 401) {
                    ApiClient.cookieJar.clear()
                    startActivity(Intent(screen, LoginActivity::class.java))
                    screen.finish()
                    return
                }
                val body = response.body()
                if (response.isSuccessful && body != null) {
                    status.text = oldStatus
                    onSuccess(body)
                } else {
                    status.text = runCatching {
                        response.errorBody()?.use { JsonParser.parseString(it.string()).asJsonObject.field("message") }
                    }.getOrNull()?.takeIf(String::isNotBlank) ?: "Permintaan gagal (${response.code()})"
                }
            }
            override fun onFailure(call: Call<JsonObject>, t: Throwable) {
                if (ready(call)) status.text = "Koneksi gagal. Periksa data terbaru sebelum mengulangi tindakan."
            }
        })
    }

    private fun corridors() {
        button(primary, "Muat ulang", ::corridors)
        button(secondary, "Lihat jadwal perjalanan") {
            (activity as? PassengerActivity)?.openWorkPage("schedules")
        }
        send(api.corridors()) { body ->
            val routes = body.items()
            status.text = if (routes.isEmpty()) "Koridor aktif belum tersedia" else "Pilih arah untuk melihat urutan halte."
            showRows(routes.map { it.field("name") to "${it.field("direction")} · ${it.items("stops").size} halte" }) { index ->
                val route = routes[index]
                AlertDialog.Builder(activity).setTitle(route.field("name"))
                    .setItems(route.items("stops").mapIndexed { i, stop -> "${i + 1}. ${stop.field("name")}" }.toTypedArray(), null)
                    .setPositiveButton("Tutup", null).show()
            }
        }
    }

    private fun schedules() {
        button(primary, "Muat ulang", ::schedules)
        send(api.passengerSchedules()) { body ->
            val schedules = body.items()
            status.text = if (schedules.isEmpty()) "Belum ada jadwal operasional" else "Jam perjalanan dalam WIB"
            showRows(schedules.map { it.field("route_name") to
                "${it.field("day")} · ${it.field("departure_time")}–${it.field("arrival_time")} · ${it.field("vehicle_name")}" })
        }
    }

    private fun inspection(scheduleId: String) {
        button(primary, "Muat ulang") { inspection(scheduleId) }
        send(api.schedule(scheduleId)) { body ->
            val schedule = body.getAsJsonObject("data")
            status.text = "${schedule.field("vehicle_name")} · ${schedule.field("route_name")}"
            showRows(schedule.items("stops").map { it.field("name") to it.field("address") })
            button(primary, "Periksa bus sebelum berangkat") {
                val checks = arrayOf("Rem & kemudi", "Ban & tekanan angin", "Lampu & klakson",
                    "Pintu & kebersihan kabin", "Bahan bakar", "GPS & perlengkapan darurat")
                val checked = BooleanArray(checks.size)
                val dialog = AlertDialog.Builder(activity).setTitle("Pemeriksaan sebelum berangkat")
                    .setMultiChoiceItems(checks, checked) { current, index, value ->
                        checked[index] = value
                        (current as AlertDialog).getButton(AlertDialog.BUTTON_POSITIVE).isEnabled = checked.all { it }
                    }.setNegativeButton("Batal", null).setPositiveButton("Mulai perjalanan") { _, _ ->
                        send(api.startTrip(payload("schedule_id", scheduleId))) {
                            (activity as? PassengerActivity)?.openPage(2)
                        }
                    }.show()
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled = false
            }
        }
    }

    private fun trips() {
        secondary.visibility = View.GONE
        button(primary, "Muat ulang", ::trips)
        send(api.trips()) { body ->
            val trips = body.items()
            val active = trips.firstOrNull { it.field("status") == "Berjalan" }
            status.text = if (active == null) "Tidak ada perjalanan aktif. Pilih tugas dari tab Jadwal." else "Perjalanan berjalan"
            showRows(trips.map { "${it.field("vehicle_name")} · ${it.field("route_name")}" to
                "${it.field("status")} · ${it.field("last_stop_name")}" })
            if (active != null) {
                val scheduleId = active.field("schedule_id")
                val tripId = active.field("id")
                send(api.schedule(scheduleId)) { detail ->
                    val stops = detail.getAsJsonObject("data").items("stops")
                    val index = stops.indexOfFirst { it.field("id") == active.field("last_stop_id") }
                    val next = stops.getOrNull(index + 1)
                    status.text = "Halte terakhir · ${active.field("last_stop_name").ifBlank { "Belum dikonfirmasi" }} · ${index + 1}/${stops.size}"
                    if (index < 0 && active.field("last_stop_id").isNotBlank()) {
                        status.text = "Halte terakhir tidak ditemukan dalam rute. Muat ulang sebelum memperbarui perjalanan."
                    } else if (next != null) {
                        button(secondary, "Tiba di ${next.field("name")}") {
                            confirm("Konfirmasi tiba di ${next.field("name")}?") {
                                send(api.passStop(tripId, payload("stop_id", next.field("id")))) { trips() }
                            }
                        }
                    } else if (index >= 0) {
                        button(secondary, "Selesaikan perjalanan") {
                            confirm("Selesaikan perjalanan ini?") { send(api.finishTrip(tripId)) { trips() } }
                        }
                    }
                }
            } else button(secondary, "Buka jadwal tugas") { (activity as? PassengerActivity)?.openPage(1) }
        }
    }

    private fun confirm(title: String, action: () -> Unit) {
        AlertDialog.Builder(activity).setTitle(title).setNegativeButton("Batal", null)
            .setPositiveButton("Konfirmasi") { _, _ -> action() }.show()
    }

    private fun reports() {
        button(primary, "Buat laporan", ::reportForm)
        button(secondary, "Muat ulang", ::reports)
        send(api.reports()) { body ->
            val reports = body.items()
            status.text = if (reports.isEmpty()) "Belum ada laporan" else "Riwayat laporan saya"
            showRows(reports.map { it.field("subject") to "${it.field("category")} · ${it.field("status")}" }) { i ->
                val report = reports[i]
                AlertDialog.Builder(activity).setTitle(report.field("subject"))
                    .setMessage(listOf(report.field("message"), report.field("response")).filter(String::isNotBlank).joinToString("\n\n"))
                    .setPositiveButton("Tutup", null).show()
            }
        }
    }

    private fun reportForm() {
        val screen = activity ?: return
        val categories = listOf("Keluhan", "Kritik", "Saran", "Lainnya")
        val fields = form()
        val category = choices(fields, categories)
        val subject = input(fields, "Judul laporan", 150)
        val message = input(fields, "Deskripsi masalah", 5000)
        val dialog = AlertDialog.Builder(screen).setTitle("Buat laporan").setView(fields)
            .setNegativeButton("Batal", null).setPositiveButton("Kirim", null).show()
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            if (subject.text.isBlank()) { subject.error = "Judul wajib diisi"; return@setOnClickListener }
            if (message.text.isBlank()) { message.error = "Deskripsi wajib diisi"; return@setOnClickListener }
            val body = payload("category", categories[category.selectedItemPosition])
            body.addProperty("subject", subject.text.toString())
            body.addProperty("message", message.text.toString())
            dialog.dismiss()
            send(api.report(body)) {
                Toast.makeText(screen, "Laporan terkirim", Toast.LENGTH_SHORT).show()
                reports()
            }
        }
    }

    private fun verifications() {
        button(primary, "Pilih dokumen pendukung") {
            startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                type = "*/*"
                addCategory(Intent.CATEGORY_OPENABLE)
                putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/jpeg", "image/png", "application/pdf"))
            }, 1)
        }
        button(secondary, "Muat ulang", ::verifications)
        send(api.verifications()) { body ->
            val entries = body.items()
            status.text = if (entries.isEmpty()) "Belum ada pengajuan" else "Status pengajuan"
            showRows(entries.map { it.field("institution") to "${it.field("category")} · ${it.field("status")}" })
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 1 && resultCode == Activity.RESULT_OK) data?.data?.let(::educationForm)
    }

    private fun educationForm(uri: Uri) {
        val screen = activity ?: return
        val fields = form()
        val categories = listOf("pelajar", "mahasiswa")
        val category = choices(fields, categories)
        val institution = input(fields, "Nama sekolah atau universitas", 150)
        val number = input(fields, "NIS atau NIM", 50)
        val dialog = AlertDialog.Builder(screen).setTitle("Ajukan verifikasi").setView(fields)
            .setNegativeButton("Batal", null).setPositiveButton("Kirim", null).show()
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            if (institution.text.isBlank()) { institution.error = "Nama institusi wajib diisi"; return@setOnClickListener }
            if (number.text.isBlank()) { number.error = "NIS atau NIM wajib diisi"; return@setOnClickListener }
            val type = screen.contentResolver.getType(uri)
            val extensions = mapOf("image/jpeg" to "jpg", "image/png" to "png", "application/pdf" to "pdf")
            val extension = extensions[type]
            if (extension == null || type == null) {
                Toast.makeText(screen, "Pilih dokumen JPG, PNG, atau PDF", Toast.LENGTH_LONG).show()
                return@setOnClickListener
            }
            val selectedCategory = categories[category.selectedItemPosition]
            val school = institution.text.toString()
            val studentNumber = number.text.toString()
            dialog.dismiss()
            primary.isEnabled = false
            secondary.isEnabled = false
            val currentView = view
            status.text = "Membaca dokumen…"
            Thread {
                val limit = 5 * 1024 * 1024
                val bytes = runCatching {
                    screen.contentResolver.openInputStream(uri)?.use { input ->
                        val output = java.io.ByteArrayOutputStream()
                        val buffer = ByteArray(8192)
                        while (true) {
                            val count = input.read(buffer)
                            if (count < 0) break
                            check(output.size() + count <= limit)
                            output.write(buffer, 0, count)
                        }
                        output.toByteArray()
                    }
                }.getOrNull()
                screen.runOnUiThread {
                    if (view !== currentView || view == null || activity !== screen) return@runOnUiThread
                    primary.isEnabled = true
                    secondary.isEnabled = true
                    if (bytes == null || bytes.isEmpty()) {
                        status.text = "Dokumen tidak bisa dibaca. Ukuran maksimal 5 MB."
                        return@runOnUiThread
                    }
                    val document = MultipartBody.Part.createFormData("document", "dokumen.$extension", bytes.toRequestBody(type.toMediaType()))
                    send(api.verifyEducation(selectedCategory.toRequestBody(), school.toRequestBody(), studentNumber.toRequestBody(), document)) {
                        verifications()
                    }
                }
            }.start()
        }
    }

    private fun form() = LinearLayout(activity).apply {
        orientation = LinearLayout.VERTICAL
        val padding = (20 * resources.displayMetrics.density).toInt()
        setPadding(padding, 0, padding, padding)
    }

    private fun choices(form: LinearLayout, items: List<String>) = Spinner(activity).apply {
        adapter = ArrayAdapter(form.context, android.R.layout.simple_spinner_dropdown_item, items)
        form.addView(this)
    }

    private fun input(form: LinearLayout, label: String, max: Int) = EditText(activity).apply {
        hint = label
        textSize = 14f
        setTextColor(android.graphics.Color.parseColor("#172033"))
        setHintTextColor(android.graphics.Color.parseColor("#71809A"))
        setBackgroundResource(R.drawable.bg_field)
        val spacing = (12 * resources.displayMetrics.density).toInt()
        setPadding(spacing, spacing, spacing, spacing)
        minHeight = (48 * resources.displayMetrics.density).toInt()
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = spacing }
        filters = arrayOf(InputFilter.LengthFilter(max))
        form.addView(this)
    }

    private fun payload(key: String, value: String) = JsonObject().apply { addProperty(key, value) }
    private fun JsonObject.field(key: String) = get(key)?.takeIf { it.isJsonPrimitive }?.asString.orEmpty()
    private fun JsonObject.items(key: String = "data") =
        get(key)?.takeIf { it.isJsonArray }?.asJsonArray?.mapNotNull { it.takeIf { value -> value.isJsonObject }?.asJsonObject }.orEmpty()

    override fun onDestroyView() {
        pending?.cancel()
        pending = null
        super.onDestroyView()
    }
}
