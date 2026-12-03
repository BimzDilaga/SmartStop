package com.smartstop.app

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.*
import com.google.gson.JsonObject
import com.smartstop.app.network.ApiClient
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response

class AdminActivity : Activity() {
    private var pending: Call<JsonObject>? = null
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        setContentView(R.layout.fragment_service)
        applySystemBarInsets()
        val title = findViewById<TextView>(R.id.serviceTitle)
        val status = findViewById<TextView>(R.id.serviceStatus)
        val list = findViewById<ListView>(R.id.serviceRows)
        val menu = findViewById<Button>(R.id.serviceSecondary)
        val reload = findViewById<Button>(R.id.serviceAction)
        val names = listOf("Dashboard", "Kelola Jadwal", "Kelola Rute", "Titik Singgah", "Info Layanan", "Kritik dan Saran")
        val endpoints = listOf("dashboard", "jadwal", "rute", "halte", "informasi", "masukan")
        var page = state?.getInt("page") ?: 0
        fun load() {
            pending?.cancel()
            title.text = names[page]
            status.text = "Memuat data admin…"
            list.adapter = null
            val call = ApiClient.api.adminPage(endpoints[page])
            pending = call
            call.enqueue(object : Callback<JsonObject> {
                override fun onFailure(call: Call<JsonObject>, t: Throwable) {
                    if (!call.isCanceled && !isDestroyed) status.text = "Koneksi gagal. Ketuk Muat ulang."
                }
                override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                    if (call.isCanceled || isDestroyed) return
                    if (response.code() == 401) {
                        startActivity(Intent(this@AdminActivity, LoginActivity::class.java).setData(android.net.Uri.parse("smartstop://login/admin")))
                        finish()
                        return
                    }
                    if (!response.isSuccessful) { status.text = "Data gagal dimuat (${response.code()})"; return }
                    val data = response.body()?.get("data")
                    val records = when {
                        data?.isJsonArray == true -> data.asJsonArray.filter { it.isJsonObject }.map { it.asJsonObject }
                        data?.isJsonObject == true -> listOf(data.asJsonObject)
                        else -> emptyList()
                    }
                    val labels = mapOf("total_passengers" to "Penumpang", "total_stops" to "Titik singgah",
                        "total_routes" to "Rute", "total_vehicles" to "Armada", "total_schedules" to "Jadwal",
                        "total_feedback" to "Masukan", "name" to "Nama", "status" to "Status",
                        "route_name" to "Rute", "vehicle_name" to "Armada", "departure_time" to "Berangkat",
                        "arrival_time" to "Tiba", "title" to "Judul", "subject" to "Judul",
                        "message" to "Pesan", "category" to "Kategori", "address" to "Alamat", "area" to "Wilayah",
                        "direction" to "Arah", "response" to "Tanggapan", "content" to "Isi informasi")
                    fun detail(row: JsonObject) = row.entrySet().filter { it.value.isJsonPrimitive && labels.containsKey(it.key) }
                        .joinToString("\n") { "${labels[it.key]} · ${it.value.asString}" }
                    val items = if (page == 0) records.flatMap { row ->
                        (row.getAsJsonObject("statistics") ?: JsonObject()).entrySet().filter { it.value.isJsonPrimitive && labels.containsKey(it.key) }
                            .map { mapOf("title" to it.value.asString, "detail" to labels[it.key].orEmpty()) }
                    } else records.map { row ->
                        val heading = listOf("name", "route_name", "title", "subject", "id")
                            .firstNotNullOfOrNull { row.get(it)?.takeIf { value -> value.isJsonPrimitive }?.asString }.orEmpty()
                        mapOf("title" to heading, "detail" to detail(row))
                    }
                    list.adapter = SimpleAdapter(this@AdminActivity, items, R.layout.service_row,
                        arrayOf("title", "detail"), intArrayOf(android.R.id.text1, android.R.id.text2))
                    status.text = if (items.isEmpty()) "Belum ada data" else "SmartStop · ${names[page]}"
                    list.setOnItemClickListener { _, _, position, _ ->
                        if (page > 0) AlertDialog.Builder(this@AdminActivity).setTitle(items[position]["title"])
                            .setMessage(detail(records[position])).setPositiveButton("Tutup", null).show()
                    }
                }
            })
        }
        menu.visibility = View.VISIBLE
        menu.text = "Menu admin"
        menu.setOnClickListener {
            AlertDialog.Builder(this).setTitle("Menu admin")
                .setItems((names + "Keluar akun").toTypedArray()) { _, index ->
                    if (index < names.size) { page = index; load() }
                    else ApiClient.api.logout().enqueue(object : Callback<JsonObject> {
                        override fun onFailure(call: Call<JsonObject>, t: Throwable) { status.text = "Gagal keluar. Coba kembali." }
                        override fun onResponse(call: Call<JsonObject>, response: Response<JsonObject>) {
                            if (response.isSuccessful || response.code() == 401) {
                                ApiClient.cookieJar.clear()
                                startActivity(Intent(this@AdminActivity, LoginActivity::class.java))
                                finish()
                            } else status.text = "Gagal keluar (${response.code()})"
                        }
                    })
                }.show()
        }
        reload.visibility = View.VISIBLE
        reload.text = "Muat ulang"
        reload.setOnClickListener { load() }
        load()
    }
    override fun onDestroy() { pending?.cancel(); super.onDestroy() }
}
