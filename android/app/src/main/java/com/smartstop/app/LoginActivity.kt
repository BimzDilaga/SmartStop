
package com.smartstop.app

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Bundle
import android.text.InputType
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.RadioGroup
import android.widget.TextView
import android.widget.Toast
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.smartstop.app.network.ApiClient
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response

class LoginActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_login)
        applySystemBarInsets()

        val email = findViewById<EditText>(R.id.etEmail)
        val password = findViewById<EditText>(R.id.etPassword)
        val roleGroup = findViewById<RadioGroup>(R.id.rgRole)
        val btnLogin = findViewById<Button>(R.id.btnLogin)
        val remember = findViewById<CheckBox>(R.id.cbRemember)
        val toggle = findViewById<TextView>(R.id.tvTogglePassword)

        val loginRole = when (intent.data?.path) {
            "/admin" -> "admin"
            "/sopir" -> "sopir"
            else -> "penumpang"
        }
        roleGroup.visibility = android.view.View.GONE
        findViewById<TextView>(R.id.loginTitle).text = when (loginRole) {
            "admin" -> "Masuk sebagai Admin"
            "sopir" -> "Masuk sebagai Sopir"
            else -> "Masuk ke SmartStop"
        }
        findViewById<TextView>(R.id.tvGoRegister).visibility =
            if (loginRole == "penumpang") android.view.View.VISIBLE else android.view.View.GONE

        email.hint = "Masukkan email"
        email.inputType =
            InputType.TYPE_CLASS_TEXT or
                    InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS

        remember.isChecked = false
        remember.isEnabled = false

        // Membuka halaman register
        findViewById<TextView>(R.id.tvGoRegister)
            .setOnClickListener {
                startActivity(
                    Intent(this, RegisterActivity::class.java)
                )
            }

        // Menampilkan dan menyembunyikan password
        toggle.setOnClickListener {
            val visible = password.inputType ==
                    (InputType.TYPE_CLASS_TEXT or
                            InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD)

            password.inputType = if (visible) {
                InputType.TYPE_CLASS_TEXT or
                        InputType.TYPE_TEXT_VARIATION_PASSWORD
            } else {
                InputType.TYPE_CLASS_TEXT or
                        InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            }

            password.setSelection(password.text.length)

            toggle.text = if (visible) {
                "Tampil"
            } else {
                "Sembunyikan"
            }
        }

        // Lupa password
        findViewById<TextView>(R.id.tvForgot)
            .setOnClickListener {
                showMessage(
                    "Fitur lupa sandi belum tersedia"
                )
            }

        // Tombol login
        btnLogin.setOnClickListener {

            val emailValue = email.text.toString().trim()
            val passwordValue = password.text.toString()

            if (emailValue.isEmpty()) {
                email.error = "Email wajib diisi"
                email.requestFocus()
                return@setOnClickListener
            }

            if (passwordValue.isEmpty()) {
                password.error = "Password wajib diisi"
                password.requestFocus()
                return@setOnClickListener
            }

            login(emailValue, passwordValue, loginRole, btnLogin)
        }
    }

    private fun login(
        email: String,
        password: String,
        role: String,
        button: Button
    ) {

        button.isEnabled = false
        button.text = "Memproses..."

        val body = JsonObject().apply {
            addProperty("email", email)
            addProperty("password", password)
        }

        // Menentukan endpoint berdasarkan peran
        val request = when (role) {
            "sopir" -> ApiClient.api.loginDriver(body)
            "admin" -> ApiClient.api.loginAdmin(body)
            else -> ApiClient.api.loginPassenger(body)
        }

        request.enqueue(object : Callback<JsonObject> {

            override fun onResponse(
                call: Call<JsonObject>,
                response: Response<JsonObject>
            ) {
                if (response.isSuccessful) {

                    // Memastikan session cookie berfungsi
                    checkSession(button)

                } else {

                    resetButton(button)

                    val message = try {
                        val error = response.errorBody()?.string()

                        JsonParser.parseString(error ?: "{}")
                            .asJsonObject
                            .get("message")
                            ?.asString ?: "Login gagal"

                    } catch (e: Exception) {
                        "Login gagal (${response.code()})"
                    }

                    showMessage(message)
                }
            }

            override fun onFailure(
                call: Call<JsonObject>,
                t: Throwable
            ) {
                resetButton(button)

                showMessage(
                    "Gagal terhubung ke server SmartStop"
                )
            }
        })
    }

    private fun checkSession(button: Button) {

        ApiClient.api.getProfile()
            .enqueue(object : Callback<JsonObject> {

                override fun onResponse(
                    call: Call<JsonObject>,
                    response: Response<JsonObject>
                ) {

                    resetButton(button)

                    if (!response.isSuccessful) {
                        showMessage(
                            "Login berhasil, tetapi sesi tidak valid"
                        )
                        return
                    }

                    val user = response.body()
                        ?.getAsJsonObject("data")

                    val name = user
                        ?.get("name")
                        ?.asString ?: "Pengguna"

                    val role = user
                        ?.get("role")
                        ?.asString ?: "-"

                    if (role == "penumpang" || role == "sopir" || role == "admin") {

                        val intent = Intent(
                            this@LoginActivity,
                            if (role == "admin") AdminActivity::class.java else PassengerActivity::class.java
                        )

                        intent.putExtra("USER_NAME", name)
                        intent.putExtra("ROLE", role)

                        startActivity(intent)
                        finish()

                        return
                    }


                    AlertDialog.Builder(this@LoginActivity)
                        .setTitle("Login Berhasil!")
                        .setMessage(
                            "Selamat datang, $name!\n\n" +
                                    "Peran: $role\n" +
                                    "Session aktif\n" +
                                    "Terhubung ke database SmartStop"
                        )
                        .setPositiveButton("OK", null)
                        .show()
                }

                override fun onFailure(
                    call: Call<JsonObject>,
                    t: Throwable
                ) {
                    resetButton(button)
                    showMessage("Gagal memeriksa sesi login")
                }
            })
    }

    private fun resetButton(button: Button) {
        button.isEnabled = true
        button.text = "Masuk Sekarang"
    }

    private fun showMessage(message: String) {
        Toast.makeText(
            this,
            message,
            Toast.LENGTH_LONG
        ).show()
    }
}
