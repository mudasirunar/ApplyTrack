package com.mudasir.applytrack.utils

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.google.firebase.auth.FirebaseAuth
import com.mudasir.applytrack.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.net.SocketTimeoutException
import java.net.URI
import java.net.UnknownHostException
import java.util.concurrent.TimeUnit

data class ExtractedJobData(
    val role: String = "",
    val companyName: String = "",
    val platform: String = "",
    val customPlatformName: String = "",
    val jobDescription: String = "",
    val url: String = ""
)

data class JobExtractionResult(
    val ok: Boolean,
    val partial: Boolean = false,
    val notAJobPosting: Boolean = false,
    val usedAi: Boolean = false,
    val cached: Boolean = false,
    val source: String? = null,
    val data: ExtractedJobData? = null,
    val extractedFields: List<String> = emptyList(),
    val missingFields: List<String> = emptyList(),
    val warning: String? = null,
    val error: String? = null
)

object JobUrlExtractor {

    private const val MAX_CACHE_ENTRIES = 50
    private const val CACHE_TTL_MS = 30L * 60L * 1000L // 30 minutes

    private data class CacheEntry(
        val expiresAtMs: Long,
        val result: JobExtractionResult
    )

    private val cacheLock = Any()
    private val memoryCache = object : LinkedHashMap<String, CacheEntry>(MAX_CACHE_ENTRIES, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, CacheEntry>?): Boolean {
            return size > MAX_CACHE_ENTRIES
        }
    }

    private val client: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(15, TimeUnit.SECONDS)
            .build()
    }

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val fieldLabels = mapOf(
        "role" to "Role / Position",
        "companyName" to "Company Name",
        "platform" to "Platform",
        "jobDescription" to "Job Description",
        "url" to "URL"
    )

    fun normalizeCacheKey(rawUrl: String): String {
        var trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) return ""
        if (!Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://").containsMatchIn(trimmed)) {
            trimmed = "https://$trimmed"
        }
        return try {
            val uri = URI(trimmed)
            val host = (uri.host ?: "").lowercase()
            if (host == "linkedin.com" || host.endsWith(".linkedin.com")) {
                val query = uri.rawQuery ?: ""
                val jobIdMatch = Regex("(?:^|&)currentJobId=(\\d+)(?:&|$)").find(query)
                val jobId = jobIdMatch?.groupValues?.getOrNull(1)
                if (!jobId.isNullOrBlank()) {
                    return "https://www.linkedin.com/jobs/view/$jobId/"
                }
            }
            uri.toString()
        } catch (_: Exception) {
            trimmed
        }
    }

    internal fun getCachedResult(key: String, nowMs: Long = System.currentTimeMillis()): JobExtractionResult? {
        if (key.isBlank()) return null
        synchronized(cacheLock) {
            val entry = memoryCache[key] ?: return null
            if (nowMs >= entry.expiresAtMs) {
                memoryCache.remove(key)
                return null
            }
            return entry.result.copy(cached = true)
        }
    }

    internal fun putCachedResult(
        key: String,
        result: JobExtractionResult,
        nowMs: Long = System.currentTimeMillis()
    ): Boolean {
        if (
            key.isBlank() ||
            !result.ok ||
            result.partial ||
            result.notAJobPosting ||
            result.data == null ||
            result.data.role.isBlank() ||
            result.data.companyName.isBlank()
        ) {
            return false
        }
        synchronized(cacheLock) {
            memoryCache[key] = CacheEntry(
                expiresAtMs = nowMs + CACHE_TTL_MS,
                result = result.copy(cached = false)
            )
        }
        return true
    }

    fun clearCache() {
        synchronized(cacheLock) {
            memoryCache.clear()
        }
    }

    fun formatExtractedFieldsSummary(extractedFields: List<String>): String {
        if (extractedFields.isEmpty()) return ""
        return extractedFields.joinToString(", ") { key -> fieldLabels[key] ?: key }
    }

    fun isNetworkAvailable(context: Context): Boolean {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                ?: return false
            val activeNetwork = cm.activeNetwork ?: return false
            val capabilities = cm.getNetworkCapabilities(activeNetwork) ?: return false
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        } catch (_: Exception) {
            false
        }
    }

    fun parseExtractionResponse(statusCode: Int, responseBody: String?): JobExtractionResult {
        val json = try {
            if (!responseBody.isNullOrBlank()) JSONObject(responseBody) else null
        } catch (_: Exception) {
            null
        }

        if (statusCode !in 200..299 || json == null || !json.optBoolean("ok", false)) {
            val serverError = json?.optString("error", "")?.takeIf { it.isNotBlank() }
            val message = when {
                serverError != null -> serverError
                statusCode == 429 -> "Too many requests — please wait a moment and try again."
                statusCode == 401 -> "Please sign in to fetch job details from a URL."
                else -> "Could not fetch details from this link. Please try again or enter them manually."
            }
            return JobExtractionResult(ok = false, error = message)
        }

        val dataObj = json.optJSONObject("data")
        val data = if (dataObj != null) {
            ExtractedJobData(
                role = dataObj.optString("role", "").trim(),
                companyName = dataObj.optString("companyName", "").trim(),
                platform = dataObj.optString("platform", "").trim(),
                customPlatformName = dataObj.optString("customPlatformName", "").trim(),
                jobDescription = dataObj.optString("jobDescription", "").trim(),
                url = dataObj.optString("url", "").trim()
            )
        } else {
            null
        }

        val extractedFields = buildList {
            val arr = json.optJSONArray("extractedFields")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val item = arr.optString(i, "").trim()
                    if (item.isNotEmpty()) add(item)
                }
            }
        }

        val missingFields = buildList {
            val arr = json.optJSONArray("missingFields")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val item = arr.optString(i, "").trim()
                    if (item.isNotEmpty()) add(item)
                }
            }
        }

        val warning = if (json.isNull("warning")) {
            null
        } else {
            json.optString("warning", "").trim().takeIf { it.isNotEmpty() }
        }

        return JobExtractionResult(
            ok = true,
            partial = json.optBoolean("partial", missingFields.isNotEmpty()),
            notAJobPosting = json.optBoolean("notAJobPosting", false),
            usedAi = json.optBoolean("usedAi", false),
            cached = json.optBoolean("cached", false),
            source = if (json.isNull("source")) null else json.optString("source", "").trim().takeIf { it.isNotEmpty() },
            data = data,
            extractedFields = extractedFields,
            missingFields = missingFields,
            warning = warning
        )
    }

    suspend fun extractJob(
        context: Context,
        rawUrl: String,
        endpointUrl: String = BuildConfig.JOB_EXTRACTOR_URL
    ): JobExtractionResult {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) {
            return JobExtractionResult(ok = false, error = "Please paste a job URL first.")
        }

        val cacheKey = normalizeCacheKey(trimmed)
        getCachedResult(cacheKey)?.let { cachedResult ->
            return cachedResult
        }

        if (!isNetworkAvailable(context)) {
            return JobExtractionResult(
                ok = false,
                error = "No internet connection. Check your network and try again."
            )
        }

        val idToken = try {
            val auth = FirebaseAuth.getInstance()
            val user = auth.currentUser ?: if (PreferencesHelper(context.applicationContext).isOfflineGuestEnabled()) {
                auth.signInAnonymously().await().user
            } else {
                null
            }
            user?.getIdToken(false)?.await()?.token
        } catch (_: Exception) {
            null
        }

        if (idToken.isNullOrBlank()) {
            return JobExtractionResult(
                ok = false,
                error = "Please sign in to fetch job details from a URL."
            )
        }

        return withContext(Dispatchers.IO) {
            try {
                val payload = JSONObject().put("url", trimmed).toString()
                val request = Request.Builder()
                    .url(endpointUrl)
                    .post(payload.toRequestBody(jsonMediaType))
                    .addHeader("Content-Type", "application/json")
                    .addHeader("Authorization", "Bearer $idToken")
                    .build()

                client.newCall(request).execute().use { response ->
                    val bodyString = response.body?.string()
                    val result = parseExtractionResponse(response.code, bodyString)
                    putCachedResult(cacheKey, result)
                    val finalKey = result.data?.url?.let { normalizeCacheKey(it) } ?: ""
                    if (finalKey.isNotBlank() && finalKey != cacheKey) {
                        putCachedResult(finalKey, result)
                    }
                    result
                }
            } catch (_: UnknownHostException) {
                JobExtractionResult(
                    ok = false,
                    error = "No internet connection. Check your network and try again."
                )
            } catch (_: SocketTimeoutException) {
                JobExtractionResult(
                    ok = false,
                    error = "The server took too long to respond. Please try again or enter details manually."
                )
            } catch (_: IOException) {
                JobExtractionResult(
                    ok = false,
                    error = "Could not reach the server. Check your internet connection and try again."
                )
            } catch (_: Exception) {
                JobExtractionResult(
                    ok = false,
                    error = "Could not fetch details from this link. Please try again or enter them manually."
                )
            }
        }
    }
}
