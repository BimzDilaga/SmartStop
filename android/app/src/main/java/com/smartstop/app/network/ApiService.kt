package com.smartstop.app.network

import com.google.gson.JsonObject
import retrofit2.Call
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Multipart
import retrofit2.http.Part
import okhttp3.MultipartBody
import okhttp3.RequestBody

interface ApiService {
    @GET("api/admin/{page}")
    fun adminPage(@Path("page") page: String): Call<JsonObject>

    @GET("api/layanan/koridor")
    fun corridors(): Call<JsonObject>

    @GET("api/layanan/jadwal")
    fun passengerSchedules(): Call<JsonObject>

    @GET("api/layanan/masukan")
    fun reports(): Call<JsonObject>

    @POST("api/layanan/masukan")
    fun report(@Body body: JsonObject): Call<JsonObject>

    @GET("api/sopir/jadwal/{id}")
    fun schedule(@Path("id") id: String): Call<JsonObject>

    @GET("api/sopir/perjalanan")
    fun trips(): Call<JsonObject>

    @POST("api/sopir/perjalanan/mulai")
    fun startTrip(@Body body: JsonObject): Call<JsonObject>

    @PUT("api/sopir/perjalanan/{id}/halte")
    fun passStop(@Path("id") id: String, @Body body: JsonObject): Call<JsonObject>

    @PUT("api/sopir/perjalanan/{id}/selesai")
    fun finishTrip(@Path("id") id: String): Call<JsonObject>

    @GET("api/penumpang/verifikasi")
    fun verifications(): Call<JsonObject>

    @Multipart
    @POST("api/penumpang/verifikasi")
    fun verifyEducation(
        @Part("category") category: RequestBody,
        @Part("institution") institution: RequestBody,
        @Part("student_number") number: RequestBody,
        @Part document: MultipartBody.Part
    ): Call<JsonObject>
    @POST("api/auth/login")
    fun loginPassenger(@Body body: JsonObject): Call<JsonObject>

    @POST("api/auth/driver/login")
    fun loginDriver(@Body body: JsonObject): Call<JsonObject>

    @POST("api/auth/admin/login")
    fun loginAdmin(@Body body: JsonObject): Call<JsonObject>

    @POST("api/auth/register")
    fun register(@Body body: JsonObject): Call<JsonObject>

    @POST("api/auth/verify-email")
    fun verifyEmail(@Body body: JsonObject): Call<JsonObject>

    @POST("api/auth/resend-verification")
    fun resendVerification(@Body body: JsonObject): Call<JsonObject>

    @GET("api/auth/me")
    fun getProfile(): Call<JsonObject>

    @POST("api/auth/logout")
    fun logout(): Call<JsonObject>

    @POST("api/auth/forgot-password")
    fun forgotPassword(@Body body: JsonObject): Call<JsonObject>

    @POST("api/auth/reset-password")
    fun resetPassword(@Body body: JsonObject): Call<JsonObject>

    @GET("api/tarif")
    fun getFares(): Call<JsonObject>

    @GET("api/rute/cari")
    fun searchRoute(
        @Query("asal") originId: String,
        @Query("tujuan") destinationId: String
    ): Call<JsonObject>

    @GET("api/penumpang/bus")
    fun getBusPositions(): Call<JsonObject>

    @GET("api/sopir/jadwal")
    fun getDriverSchedule(): Call<JsonObject>

    @GET("api/halte")
    fun getStops(): Call<JsonObject>
}
