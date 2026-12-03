
package com.smartstop.app

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.text.InputType
import android.text.InputFilter
import android.text.method.HideReturnsTransformationMethod
import android.text.method.PasswordTransformationMethod
import android.util.Patterns
import android.view.View
import android.widget.*
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.smartstop.app.network.ApiClient
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response

class RegisterActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_register)
        applySystemBarInsets()

        val name = findViewById<EditText>(R.id.etName)
        val email = findViewById<EditText>(R.id.etEmail)
        val password = findViewById<EditText>(R.id.etPassword)
        val roles = findViewById<RadioGroup>(R.id.rgRole)
        val toggle = findViewById<TextView>(R.id.tvTogglePassword)
        val btnRegister = findViewById<Button>(R.id.btnRegister)

        // Pendaftaran hanya untuk penumpang
        roles.check(R.id.rbPenumpang)

        findViewById<RadioButton>(R.id.rbSupir)
            .isEnabled = false

        findViewById<RadioButton>(R.id.rbAdmin)
            .isEnabled = false

        findViewById<View>(R.id.driverFields)
            .visibility = View.GONE

        btnRegister.text = "Daftar Akun"

        findViewById<TextView>(R.id.tvGoLogin)
            .setOnClickListener { finish() }

        findViewById<TextView>(R.id.tvLoginBottom)
            .setOnClickListener { finish() }

        // Tampilkan atau sembunyikan password
        toggle.setOnClickListener {

            val hidden = password.transformationMethod is PasswordTransformationMethod

            password.transformationMethod = if (hidden) {
                HideReturnsTransformationMethod.getInstance()
            } else {
                PasswordTransformationMethod.getInstance()
            }

            toggle.text = if (hidden) {
                "Sembunyikan"
            } else {
                "Lihat"
            }

            password.setSelection(password.text.length)
        }

        btnRegister.setOnClickListener {

            val nameValue = name.text.toString().trim()
            val emailValue = email.text.toString().trim()
            val passwordValue = password.text.toString()

            if (nameValue.isEmpty() || nameValue.length > 100) {
                name.error = "Masukkan nama yang valid"
                return@setOnClickListener
            }

            if (!Patterns.EMAIL_ADDRESS
                    .matcher(emailValue).matches()) {

                email.error = "Email tidak valid"
                return@setOnClickListener
            }

            if (passwordValue.length < 8 ||
                passwordValue.toByteArray(Charsets.UTF_8).size > 72) {
                password.error = "Minimal 8 karakter, maksimal 72 byte"
                return@setOnClickListener
            }

            register(
                nameValue,
                emailValue,
                passwordValue,
                btnRegister
            )
        }
    }

    private fun register(
        name: String,
        email: String,
        password: String,
        button: Button
    ) {

        button.isEnabled = false
        button.text = "Memproses..."

        val body = JsonObject().apply {
            addProperty("name", name)
            addProperty("email", email)
            addProperty("password", password)
            addProperty("category", "umum")
        }

        ApiClient.api.register(body)
            .enqueue(object : Callback<JsonObject> {

                override fun onResponse(
                    call: Call<JsonObject>,
                    response: Response<JsonObject>
                ) {

                    button.isEnabled = true
                    button.text = "Daftar Akun"

                    if (response.isSuccessful) {
                        showOtpDialog(email)
                    } else if (response.code() == 409) {

                        AlertDialog.Builder(this@RegisterActivity)
                            .setTitle("Email sudah terdaftar")
                            .setMessage(
                                "Jika akun belum diverifikasi, " +
                                        "lanjutkan verifikasi OTP."
                            )
                            .setPositiveButton("Verifikasi") { _, _ ->
                                showOtpDialog(email)
                            }
                            .setNegativeButton("Batal", null)
                            .show()

                    } else {
                        showMessage(getError(response))
                    }
                }

                override fun onFailure(
                    call: Call<JsonObject>,
                    t: Throwable
                ) {
                    button.isEnabled = true
                    button.text = "Daftar Akun"

                    showMessage(
                        "Gagal terhubung ke server"
                    )
                }
            })
    }

    private fun showOtpDialog(email: String) {

        val input = EditText(this).apply {
            hint = "Masukkan 6 digit OTP"
            inputType = InputType.TYPE_CLASS_NUMBER
            filters = arrayOf(InputFilter.LengthFilter(6))
            gravity = android.view.Gravity.CENTER
        }

        val dialog = AlertDialog.Builder(this)
            .setTitle("Verifikasi Email")
            .setMessage(
                "Masukkan kode OTP yang dikirim ke:\n$email"
            )
            .setView(input)
            .setPositiveButton("Verifikasi", null)
            .setNeutralButton("Kirim Ulang", null)
            .setNegativeButton("Batal", null)
            .create()

        dialog.show()

        val verifyButton = dialog.getButton(
            AlertDialog.BUTTON_POSITIVE
        )

        val resendButton = dialog.getButton(
            AlertDialog.BUTTON_NEUTRAL
        )

        verifyButton.setOnClickListener {

            val otp = input.text.toString()

            if (otp.length != 6) {
                input.error = "OTP harus 6 digit"
                return@setOnClickListener
            }

            verifyButton.isEnabled = false
            resendButton.isEnabled = false

            val body = JsonObject().apply {
                addProperty("email", email)
                addProperty("otp", otp)
            }

            ApiClient.api.verifyEmail(body)
                .enqueue(object : Callback<JsonObject> {

                    override fun onResponse(
                        call: Call<JsonObject>,
                        response: Response<JsonObject>
                    ) {

                        verifyButton.isEnabled = true
                        resendButton.isEnabled = true

                        if (response.isSuccessful) {

                            dialog.dismiss()

                            AlertDialog.Builder(
                                this@RegisterActivity
                            )
                                .setTitle("Pendaftaran Berhasil!")
                                .setMessage(
                                    "Akun SmartStop sudah aktif. " +
                                            "Silakan masuk menggunakan akunmu."
                                )
                                .setCancelable(false)
                                .setPositiveButton("Masuk") { _, _ ->
                                    finish()
                                }
                                .show()

                        } else {
                            showMessage(getError(response))
                        }
                    }

                    override fun onFailure(
                        call: Call<JsonObject>,
                        t: Throwable
                    ) {
                        verifyButton.isEnabled = true
                        resendButton.isEnabled = true
                        showMessage("Koneksi server gagal")
                    }
                })
        }

        resendButton.setOnClickListener {

            resendButton.isEnabled = false

            val body = JsonObject().apply {
                addProperty("email", email)
            }

            ApiClient.api.resendVerification(body)
                .enqueue(object : Callback<JsonObject> {

                    override fun onResponse(
                        call: Call<JsonObject>,
                        response: Response<JsonObject>
                    ) {

                        resendButton.isEnabled = true

                        if (response.isSuccessful) {
                            showMessage(
                                "Jika akun belum aktif, OTP baru akan dikirim"
                            )
                        } else {
                            showMessage(getError(response))
                        }
                    }

                    override fun onFailure(
                        call: Call<JsonObject>,
                        t: Throwable
                    ) {
                        resendButton.isEnabled = true
                        showMessage("Gagal mengirim ulang OTP")
                    }
                })
        }
    }

    private fun getError(
        response: Response<JsonObject>
    ): String {
        return try {

            val error = response.errorBody()?.string()

            JsonParser.parseString(error ?: "{}")
                .asJsonObject
                .get("message")
                ?.asString ?: "Terjadi kesalahan"

        } catch (e: Exception) {
            "Terjadi kesalahan (${response.code()})"
        }
    }

    private fun showMessage(message: String) {
        Toast.makeText(
            this,
            message,
            Toast.LENGTH_LONG
        ).show()
    }
}
