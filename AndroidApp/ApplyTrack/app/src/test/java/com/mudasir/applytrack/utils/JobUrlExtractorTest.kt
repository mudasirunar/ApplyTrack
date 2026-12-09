package com.mudasir.applytrack.utils

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class JobUrlExtractorTest {

    @Test
    fun parseExtractionResponse_parsesFullSuccessPayload() {
        val body = """
            {
              "ok": true,
              "partial": false,
              "data": {
                "role": "Android Engineer",
                "companyName": "Acme Corp",
                "platform": "Other",
                "customPlatformName": "Greenhouse",
                "jobDescription": "Build modern Jetpack Compose apps.",
                "url": "https://boards.greenhouse.io/acme/jobs/123"
              },
              "extractedFields": ["role", "companyName", "platform", "jobDescription", "url"],
              "missingFields": [],
              "warning": null
            }
        """.trimIndent()

        val result = JobUrlExtractor.parseExtractionResponse(200, body)
        assertTrue(result.ok)
        assertFalse(result.partial)
        assertFalse(result.notAJobPosting)
        assertNull(result.warning)
        assertNotNull(result.data)
        assertEquals("Android Engineer", result.data?.role)
        assertEquals("Acme Corp", result.data?.companyName)
        assertEquals("Other", result.data?.platform)
        assertEquals("Greenhouse", result.data?.customPlatformName)
        assertEquals("Build modern Jetpack Compose apps.", result.data?.jobDescription)
        assertEquals(5, result.extractedFields.size)
    }

    @Test
    fun parseExtractionResponse_handlesNotAJobPostingWarning() {
        val body = """
            {
              "ok": true,
              "partial": true,
              "notAJobPosting": true,
              "data": {
                "role": "",
                "companyName": "",
                "platform": "Website",
                "customPlatformName": "",
                "jobDescription": "",
                "url": "https://search.google.com/search-console/about"
              },
              "extractedFields": ["url"],
              "missingFields": ["Role / Position", "Company Name", "Job Description"],
              "warning": "This link does not look like a specific job posting, so unrelated text was skipped."
            }
        """.trimIndent()

        val result = JobUrlExtractor.parseExtractionResponse(200, body)
        assertTrue(result.ok)
        assertTrue(result.partial)
        assertTrue(result.notAJobPosting)
        assertEquals("", result.data?.role)
        assertTrue(result.warning?.contains("not look like a specific job posting") == true)
    }

    @Test
    fun parseExtractionResponse_handlesRateLimitAndAuthErrors() {
        val rateLimited = JobUrlExtractor.parseExtractionResponse(
            429,
            """{"ok":false,"error":"Too many requests — please wait a moment and try again."}"""
        )
        assertFalse(rateLimited.ok)
        assertTrue(rateLimited.error?.contains("Too many requests") == true)

        val unauth = JobUrlExtractor.parseExtractionResponse(401, "")
        assertFalse(unauth.ok)
        assertTrue(unauth.error?.contains("sign in", ignoreCase = true) == true)
    }

    @Test
    fun formatExtractedFieldsSummary_mapsKeysToReadableLabels() {
        val summary = JobUrlExtractor.formatExtractedFieldsSummary(
            listOf("role", "companyName", "platform", "jobDescription", "url")
        )
        assertEquals(
            "Role / Position, Company Name, Platform, Job Description, URL",
            summary
        )
    }
}
