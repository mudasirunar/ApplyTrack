package com.mudasir.applytrack.ui.jobaddedit

import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.TextButton
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.filled.Close
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import coil.compose.AsyncImage
import com.mudasir.applytrack.BuildConfig
import com.mudasir.applytrack.model.Attachment
import com.mudasir.applytrack.ui.components.DeletedAlertDialog
import com.mudasir.applytrack.ui.JobViewModel
import com.mudasir.applytrack.utils.AttachmentHelper
import com.mudasir.applytrack.utils.JobUrlExtractor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

private data class AddEditFormSnapshot(
    val role: String,
    val companyName: String,
    val platform: String,
    val customPlatformName: String,
    val email: String,
    val url: String,
    val status: String,
    val statusDate: String,
    val jobDescription: String,
    val notes: String,
    val resumeKey: String,
    val coverLetterKey: String,
    val additionalDocKey: String,
    val screenshotKeys: List<String>
)

private fun ScreenAttachment?.snapshotKey(): String {
    if (this == null) return ""
    return attachment?.fileName ?: uri?.toString() ?: ""
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddEditScreen(
    viewModel: JobViewModel,
    jobId: Long?,
    onNavigateBack: () -> Unit,
    onNavigateToApplications: () -> Unit,
    onNavigateToPdfViewer: ((String?, String?, String?) -> Unit)? = null
) {
    val selectedApp by viewModel.selectedApplication.collectAsStateWithLifecycle()
    var previewScreenshotIndex by remember { mutableStateOf<Int?>(null) }
    var previewDocumentState by remember { mutableStateOf<ScreenAttachment?>(null) }

    var hasLoadedOnce by remember(jobId) { mutableStateOf(false) }

    // Load job data if editing
    LaunchedEffect(jobId) {
        if (jobId != null) {
            viewModel.loadApplicationById(jobId)
        } else {
            viewModel.clearSelectedApplication()
        }
    }

    // Input States
    var companyName by remember { mutableStateOf("") }
    var role by remember { mutableStateOf("") }
    var platform by remember { mutableStateOf("LinkedIn") }
    var customPlatformName by remember { mutableStateOf("") }
    var url by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var status by remember { mutableStateOf("Applied") }
    var jobDescription by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }
    var appliedDateEpoch by remember { mutableStateOf(System.currentTimeMillis()) }

    val context = LocalContext.current
    val focusManager = LocalFocusManager.current
    val scope = rememberCoroutineScope()

    var resumeState by remember { mutableStateOf<ScreenAttachment?>(null) }
    var coverLetterState by remember { mutableStateOf<ScreenAttachment?>(null) }
    var additionalDocumentState by remember { mutableStateOf<ScreenAttachment?>(null) }
    var screenshotsList by remember { mutableStateOf<List<ScreenAttachment>>(emptyList()) }
    var isSaving by remember { mutableStateOf(false) }
    var importUrl by remember { mutableStateOf("") }
    var isExtracting by remember { mutableStateOf(false) }
    var importFeedback by remember { mutableStateOf<UrlImportFeedback?>(null) }

    var showDiscardDialog by remember { mutableStateOf(false) }

    // Dropdown expanded states
    var platformExpanded by remember { mutableStateOf(false) }
    var statusExpanded by remember { mutableStateOf(false) }

    // Date Picker show state
    var showDatePicker by remember { mutableStateOf(false) }

    val sdf = remember { SimpleDateFormat("MM/dd/yyyy", Locale.getDefault()) }
    val formattedDateString = remember(appliedDateEpoch) { sdf.format(Date(appliedDateEpoch)) }

    val currentSnapshot = AddEditFormSnapshot(
        role = role.trim(),
        companyName = companyName.trim(),
        platform = platform,
        customPlatformName = if (platform == "Other") customPlatformName.trim() else "",
        email = if (platform == "Email") email.trim() else "",
        url = url.trim(),
        status = status,
        statusDate = formattedDateString,
        jobDescription = jobDescription.trim(),
        notes = notes.trim(),
        resumeKey = resumeState.snapshotKey(),
        coverLetterKey = coverLetterState.snapshotKey(),
        additionalDocKey = additionalDocumentState.snapshotKey(),
        screenshotKeys = screenshotsList.map { it.snapshotKey() }
    )

    var initialSnapshot by remember(jobId) {
        mutableStateOf(if (jobId == null) currentSnapshot else null)
    }

    // Sync state when loading existing values
    LaunchedEffect(selectedApp, jobId) {
        if (jobId != null && !hasLoadedOnce) {
            selectedApp?.let { app ->
                if (app.id == jobId) {
                    hasLoadedOnce = true
                    val loadedCompany = app.companyName ?: ""
                    val loadedRole = app.role ?: ""
                    val rawPlatform = app.platform ?: "LinkedIn"

                    val standardPlatforms = listOf("LinkedIn", "Indeed", "Email", "Website", "Other")
                    val loadedPlatform: String
                    val loadedCustomPlatform: String
                    if (rawPlatform in standardPlatforms) {
                        loadedPlatform = rawPlatform
                        loadedCustomPlatform = ""
                    } else {
                        loadedPlatform = "Other"
                        loadedCustomPlatform = rawPlatform
                    }

                    val loadedUrl = app.url ?: ""
                    val loadedEmail = app.email ?: ""
                    val loadedStatus = app.status
                    val loadedDesc = app.jobDescription ?: ""
                    val loadedNotes = app.notes ?: ""
                    val loadedEpoch = app.statusHistory?.lastOrNull()?.timestamp ?: app.createdAt

                    val loadedResume = app.resume?.let { ScreenAttachment(attachment = it) }
                    val loadedCoverLetter = app.coverLetter?.let { ScreenAttachment(attachment = it) }
                    val loadedAdditionalDoc = app.additionalDocument?.let { ScreenAttachment(attachment = it) }
                    val loadedScreenshots = app.screenshots?.map { ScreenAttachment(attachment = it) } ?: emptyList()

                    companyName = loadedCompany
                    role = loadedRole
                    platform = loadedPlatform
                    customPlatformName = loadedCustomPlatform
                    url = loadedUrl
                    importUrl = loadedUrl
                    email = loadedEmail
                    status = loadedStatus
                    jobDescription = loadedDesc
                    notes = loadedNotes
                    appliedDateEpoch = loadedEpoch
                    resumeState = loadedResume
                    coverLetterState = loadedCoverLetter
                    additionalDocumentState = loadedAdditionalDoc
                    screenshotsList = loadedScreenshots

                    initialSnapshot = AddEditFormSnapshot(
                        role = loadedRole.trim(),
                        companyName = loadedCompany.trim(),
                        platform = loadedPlatform,
                        customPlatformName = if (loadedPlatform == "Other") loadedCustomPlatform.trim() else "",
                        email = if (loadedPlatform == "Email") loadedEmail.trim() else "",
                        url = loadedUrl.trim(),
                        status = loadedStatus,
                        statusDate = sdf.format(Date(loadedEpoch)),
                        jobDescription = loadedDesc.trim(),
                        notes = loadedNotes.trim(),
                        resumeKey = loadedResume.snapshotKey(),
                        coverLetterKey = loadedCoverLetter.snapshotKey(),
                        additionalDocKey = loadedAdditionalDoc.snapshotKey(),
                        screenshotKeys = loadedScreenshots.map { it.snapshotKey() }
                    )
                }
            }
        }
    }

    val hasUnsavedChanges = !isSaving && initialSnapshot != null && currentSnapshot != initialSnapshot

    val requestNavigateBack: () -> Unit = {
        if (!isSaving) {
            if (hasUnsavedChanges) {
                showDiscardDialog = true
            } else {
                onNavigateBack()
            }
        }
    }

    BackHandler(enabled = isSaving || hasUnsavedChanges) {
        if (!isSaving) {
            showDiscardDialog = true
        }
    }

    val resumeLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        uri?.let {
            val size = AttachmentHelper.getFileSize(context, it)
            if (size > AttachmentHelper.MAX_ATTACHMENT_SIZE_BYTES) {
                Toast.makeText(context, "File exceeds 10MB limit. Please choose a smaller PDF.", Toast.LENGTH_LONG).show()
            } else {
                resumeState = ScreenAttachment(uri = it)
            }
        }
    }

    val coverLetterLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        uri?.let {
            val size = AttachmentHelper.getFileSize(context, it)
            if (size > AttachmentHelper.MAX_ATTACHMENT_SIZE_BYTES) {
                Toast.makeText(context, "File exceeds 10MB limit. Please choose a smaller PDF.", Toast.LENGTH_LONG).show()
            } else {
                coverLetterState = ScreenAttachment(uri = it)
            }
        }
    }

    val additionalDocLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        uri?.let {
            val size = AttachmentHelper.getFileSize(context, it)
            if (size > AttachmentHelper.MAX_ATTACHMENT_SIZE_BYTES) {
                Toast.makeText(context, "File exceeds 10MB limit. Please choose a smaller PDF.", Toast.LENGTH_LONG).show()
            } else {
                additionalDocumentState = ScreenAttachment(uri = it)
            }
        }
    }

    val screenshotsLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        uri?.let {
            if (screenshotsList.size >= 3) {
                Toast.makeText(context, "Maximum 3 screenshots allowed", Toast.LENGTH_SHORT).show()
                return@let
            }
            val size = AttachmentHelper.getFileSize(context, it)
            if (size > AttachmentHelper.MAX_ATTACHMENT_SIZE_BYTES) {
                Toast.makeText(context, "Image exceeds 10MB limit. Please choose a smaller image.", Toast.LENGTH_LONG).show()
            } else {
                screenshotsList = screenshotsList + ScreenAttachment(uri = it)
            }
        }
    }

    Scaffold(
        topBar = {
            key(MaterialTheme.colorScheme.surface) {
                TopAppBar(
                    title = {
                        Text(
                            text = if (jobId == null) "New Application" else "Edit Application",
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    },
                    navigationIcon = {
                        IconButton(
                            onClick = requestNavigateBack,
                            enabled = !isSaving,
                            modifier = Modifier.testTag("back_button")
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = "Navigate Back",
                                tint = if (isSaving) {
                                    MaterialTheme.colorScheme.onSurface.copy(alpha = 0.38f)
                                } else {
                                    MaterialTheme.colorScheme.onSurface
                                }
                            )
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = MaterialTheme.colorScheme.surface
                    )
                )
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .imePadding()
                .background(MaterialTheme.colorScheme.background)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 20.dp)
                    .padding(bottom = 90.dp),
                verticalArrangement = Arrangement.spacedBy(20.dp)
            ) {
                UrlImportCard(
                    importUrl = importUrl,
                    onImportUrlChange = { importUrl = it },
                    isExtracting = isExtracting,
                    feedback = importFeedback,
                    enabled = !isSaving,
                    onFetch = {
                        if (isExtracting || isSaving) return@UrlImportCard
                        focusManager.clearFocus()
                        isExtracting = true
                        importFeedback = null
                        scope.launch {
                            val result = JobUrlExtractor.extractJob(context, importUrl)
                            isExtracting = false

                            if (!result.ok) {
                                importFeedback = UrlImportFeedback(
                                    type = UrlImportFeedbackType.ERROR,
                                    title = "Fetch Failed",
                                    message = result.error
                                        ?: "Could not fetch details from this link. Please try again."
                                )
                                return@launch
                            }

                            val extracted = result.data
                            if (extracted != null) {
                                if (extracted.role.isNotBlank()) role = extracted.role
                                if (extracted.companyName.isNotBlank()) companyName = extracted.companyName
                                if (extracted.jobDescription.isNotBlank()) jobDescription = extracted.jobDescription
                                if (extracted.url.isNotBlank()) {
                                    url = extracted.url
                                    importUrl = extracted.url
                                }
                                if (!result.notAJobPosting && extracted.platform.isNotBlank()) {
                                    val standardPlatforms = listOf("LinkedIn", "Indeed", "Email", "Website")
                                    val matched = standardPlatforms.firstOrNull {
                                        it.equals(extracted.platform, ignoreCase = true)
                                    }
                                    if (matched != null) {
                                        platform = matched
                                        customPlatformName = ""
                                    } else {
                                        platform = "Other"
                                        customPlatformName = extracted.customPlatformName.ifBlank {
                                            extracted.platform
                                        }
                                    }
                                }
                            }

                            val filledSummary = JobUrlExtractor.formatExtractedFieldsSummary(result.extractedFields)
                            val showAiIndicator = BuildConfig.DEBUG && result.usedAi
                            importFeedback = when {
                                result.notAJobPosting -> UrlImportFeedback(
                                    type = UrlImportFeedbackType.WARNING,
                                    title = "Not a Job Posting",
                                    message = result.warning
                                        ?: "This link does not look like a specific job posting. Check the URL or enter details manually.",
                                    showAiIndicator = showAiIndicator
                                )
                                !result.warning.isNullOrBlank() -> UrlImportFeedback(
                                    type = UrlImportFeedbackType.WARNING,
                                    title = if (filledSummary.isNotBlank()) {
                                        "Partially Filled ($filledSummary)"
                                    } else {
                                        "Partially Filled"
                                    },
                                    message = result.warning,
                                    showAiIndicator = showAiIndicator
                                )
                                else -> UrlImportFeedback(
                                    type = UrlImportFeedbackType.SUCCESS,
                                    title = "Details Fetched",
                                    message = if (filledSummary.isNotBlank()) {
                                        "Filled $filledSummary. Review below before saving."
                                    } else {
                                        "Fields updated from link."
                                    },
                                    showAiIndicator = showAiIndicator
                                )
                            }
                        }
                    }
                )

                JobDetailsCard(
                    role = role,
                    onRoleChange = { role = it },
                    companyName = companyName,
                    onCompanyNameChange = { companyName = it },
                    enabled = !isSaving
                )

                PlatformDateCard(
                    platform = platform,
                    onPlatformChange = { platform = it },
                    platformExpanded = platformExpanded,
                    onPlatformExpandedChange = { if (!isSaving) platformExpanded = it },
                    customPlatformName = customPlatformName,
                    onCustomPlatformNameChange = { customPlatformName = it },
                    email = email,
                    onEmailChange = { email = it },
                    url = url,
                    onUrlChange = { url = it },
                    status = status,
                    onStatusChange = { status = it },
                    statusExpanded = statusExpanded,
                    onStatusExpandedChange = { if (!isSaving) statusExpanded = it },
                    formattedDateString = formattedDateString,
                    showDatePicker = showDatePicker,
                    onDateClick = { if (!isSaving) showDatePicker = true },
                    enabled = !isSaving
                )

                NotesDescriptionCard(
                    jobDescription = jobDescription,
                    onJobDescriptionChange = { jobDescription = it },
                    notes = notes,
                    onNotesChange = { notes = it },
                    enabled = !isSaving
                )

                AttachmentsCard(
                    resumeState = resumeState,
                    onPickResume = { resumeLauncher.launch("application/pdf") },
                    onRemoveResume = { resumeState = null },
                    onViewResume = {
                        if (resumeState != null) {
                            previewDocumentState = resumeState
                        }
                    },
                    coverLetterState = coverLetterState,
                    onPickCoverLetter = { coverLetterLauncher.launch("application/pdf") },
                    onRemoveCoverLetter = { coverLetterState = null },
                    onViewCoverLetter = {
                        if (coverLetterState != null) {
                            previewDocumentState = coverLetterState
                        }
                    },
                    additionalDocumentState = additionalDocumentState,
                    onPickAdditionalDoc = { additionalDocLauncher.launch("application/pdf") },
                    onRemoveAdditionalDoc = { additionalDocumentState = null },
                    onViewAdditionalDoc = {
                        if (additionalDocumentState != null) {
                            previewDocumentState = additionalDocumentState
                        }
                    },
                    screenshotsList = screenshotsList,
                    onAddScreenshot = { screenshotsLauncher.launch("image/*") },
                    onRemoveScreenshot = { index ->
                        screenshotsList = screenshotsList.toMutableList().apply { removeAt(index) }
                    },
                    onViewScreenshot = { index ->
                        if (!isSaving) previewScreenshotIndex = index
                    },
                    enabled = !isSaving
                )
            }

            SaveButtonContainer(
                isSaving = isSaving,
                jobId = jobId,
                onSave = {
                    if (isSaving) return@SaveButtonContainer
                    focusManager.clearFocus()
                    platformExpanded = false
                    statusExpanded = false
                    showDatePicker = false
                    isSaving = true
                    scope.launch {
                        try {
                            val resumeVal = resumeState
                            val coverLetterVal = coverLetterState
                            val additionalDocVal = additionalDocumentState
                            val screenshotsVal = screenshotsList
                            val currentJobVal = selectedApp
                            val companyNameVal = companyName
                            val roleVal = role
                            val platformVal = platform
                            val customPlatformNameVal = customPlatformName
                            val urlVal = url
                            val emailVal = email
                            val statusVal = status
                            val jobDescriptionVal = jobDescription
                            val notesVal = notes
                            val appliedDateEpochVal = appliedDateEpoch

                            var finalResume: Attachment? = null
                            var finalCoverLetter: Attachment? = null
                            var finalAdditionalDoc: Attachment? = null
                            var finalScreenshots: List<Attachment> = emptyList()

                            withContext(Dispatchers.IO) {
                                finalResume = resumeVal?.let { item ->
                                    if (item.attachment != null) {
                                        item.attachment
                                    } else {
                                        val uri = item.uri!!
                                        val origName = AttachmentHelper.getFileName(context, uri)
                                        val ext = AttachmentHelper.getFileExtension(origName)
                                        val uniqueName = "${UUID.randomUUID()}.$ext"
                                        AttachmentHelper.copyUriToInternalStorage(context, uri, uniqueName)
                                        Attachment(uniqueName, origName)
                                    }
                                }

                                finalCoverLetter = coverLetterVal?.let { item ->
                                    if (item.attachment != null) {
                                        item.attachment
                                    } else {
                                        val uri = item.uri!!
                                        val origName = AttachmentHelper.getFileName(context, uri)
                                        val ext = AttachmentHelper.getFileExtension(origName)
                                        val uniqueName = "${UUID.randomUUID()}.$ext"
                                        AttachmentHelper.copyUriToInternalStorage(context, uri, uniqueName)
                                        Attachment(uniqueName, origName)
                                    }
                                }

                                finalAdditionalDoc = additionalDocVal?.let { item ->
                                    if (item.attachment != null) {
                                        item.attachment
                                    } else {
                                        val uri = item.uri!!
                                        val origName = AttachmentHelper.getFileName(context, uri)
                                        val ext = AttachmentHelper.getFileExtension(origName)
                                        val uniqueName = "${UUID.randomUUID()}.$ext"
                                        AttachmentHelper.copyUriToInternalStorage(context, uri, uniqueName)
                                        Attachment(uniqueName, origName)
                                    }
                                }

                                finalScreenshots = screenshotsVal.map { item ->
                                    if (item.attachment != null) {
                                        item.attachment
                                    } else {
                                        val uri = item.uri!!
                                        val origName = AttachmentHelper.getFileName(context, uri)
                                        val ext = AttachmentHelper.getFileExtension(origName)
                                        val uniqueName = "${UUID.randomUUID()}.$ext"
                                        AttachmentHelper.copyUriToInternalStorage(context, uri, uniqueName)
                                        Attachment(uniqueName, origName)
                                    }
                                }

                                if (currentJobVal != null) {
                                    val deletedAttachments = mutableListOf<Pair<String, Attachment>>()
                                    
                                    if (currentJobVal.resume != null && (finalResume == null || finalResume?.fileName != currentJobVal.resume.fileName)) {
                                        deletedAttachments.add("resumes" to currentJobVal.resume)
                                    }
                                    if (currentJobVal.coverLetter != null && (finalCoverLetter == null || finalCoverLetter?.fileName != currentJobVal.coverLetter.fileName)) {
                                        deletedAttachments.add("cover_letters" to currentJobVal.coverLetter)
                                    }
                                    if (currentJobVal.additionalDocument != null && (finalAdditionalDoc == null || finalAdditionalDoc?.fileName != currentJobVal.additionalDocument.fileName)) {
                                        deletedAttachments.add("additional_documents" to currentJobVal.additionalDocument)
                                    }
                                    val currentScreenshots = currentJobVal.screenshots ?: emptyList()
                                    for (oldScreenshot in currentScreenshots) {
                                        if (finalScreenshots.none { it.fileName == oldScreenshot.fileName }) {
                                            deletedAttachments.add("screenshots" to oldScreenshot)
                                        }
                                    }
                                    
                                    if (deletedAttachments.isNotEmpty()) {
                                        deletedAttachments.forEach { (_, attachment) ->
                                            AttachmentHelper.deleteFile(context, attachment.fileName)
                                        }
                                        
                                        val userId = viewModel.authManager.currentUser?.uid
                                        if (userId != null) {
                                            val supabaseHelper = com.mudasir.applytrack.data.sync.SupabaseStorageHelper()
                                            deletedAttachments.forEach { (type, attachment) ->
                                                try {
                                                    supabaseHelper.deleteFile(userId, type, attachment.fileName)
                                                } catch (e: Exception) {
                                                    e.printStackTrace()
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            val finalPlatform = when (platformVal) {
                                "Other" -> customPlatformNameVal.trim().ifEmpty { "Other" }
                                else -> platformVal
                            }
                            
                            val finalUrl = urlVal.trim().ifEmpty { null }
                            val finalEmail = if (platformVal == "Email") emailVal.trim().ifEmpty { null } else null

                            viewModel.saveJobApplication(
                                companyName = companyNameVal,
                                role = roleVal,
                                platform = finalPlatform,
                                status = statusVal,
                                jobDescription = jobDescriptionVal,
                                notes = notesVal,
                                url = finalUrl,
                                email = finalEmail,
                                timeApplied = appliedDateEpochVal,
                                resume = finalResume,
                                coverLetter = finalCoverLetter,
                                additionalDocument = finalAdditionalDoc,
                                screenshots = finalScreenshots,
                                onSuccess = onNavigateBack
                            )
                        } catch (e: Exception) {
                            isSaving = false
                            Toast.makeText(context, "Failed to save: ${e.localizedMessage}", Toast.LENGTH_LONG).show()
                        }
                    }
                },
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
    }

    if (showDiscardDialog) {
        AlertDialog(
            onDismissRequest = { showDiscardDialog = false },
            title = {
                Text(
                    text = "Discard changes?",
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Text("You have unsaved changes. Leave without saving?")
            },
            dismissButton = {
                TextButton(onClick = { showDiscardDialog = false }) {
                    Text("Keep Editing")
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        showDiscardDialog = false
                        onNavigateBack()
                    },
                    colors = ButtonDefaults.textButtonColors(
                        contentColor = MaterialTheme.colorScheme.error
                    )
                ) {
                    Text("Discard", fontWeight = FontWeight.SemiBold)
                }
            }
        )
    }

    if (showDatePicker) {
        AddEditDatePickerDialog(
            appliedDateEpoch = appliedDateEpoch,
            onDateSelected = { appliedDateEpoch = it },
            onDismiss = {
                showDatePicker = false
                focusManager.clearFocus()
            }
        )
    }

    if (jobId != null && hasLoadedOnce && selectedApp == null) {
        DeletedAlertDialog(
            onConfirm = onNavigateToApplications
        )
    }

    if (previewScreenshotIndex != null) {
        val idx = previewScreenshotIndex!!
        val item = screenshotsList.getOrNull(idx)
        if (item != null) {
            androidx.compose.ui.window.Dialog(
                onDismissRequest = { previewScreenshotIndex = null },
                properties = androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color.Black)
                ) {
                    val model = if (item.attachment != null) {
                        AttachmentHelper.getAttachmentFile(context, item.attachment.fileName)
                    } else {
                        item.uri
                    }
                    AsyncImage(
                        model = model,
                        contentDescription = "Screenshot Preview",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxSize()
                    )
                    IconButton(
                        onClick = { previewScreenshotIndex = null },
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(16.dp)
                            .background(Color.Black.copy(alpha = 0.5f), CircleShape)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Close,
                            contentDescription = "Close Preview",
                            tint = Color.White
                        )
                    }
                }
            }
        }
    }

    if (previewDocumentState != null) {
        val att = previewDocumentState!!
        androidx.compose.ui.window.Dialog(
            onDismissRequest = { previewDocumentState = null },
            properties = androidx.compose.ui.window.DialogProperties(
                usePlatformDefaultWidth = false,
                decorFitsSystemWindows = false
            )
        ) {
            val fileName = att.attachment?.fileName ?: ""
            val originalName = att.attachment?.originalName
                ?: att.uri?.let { AttachmentHelper.getFileName(context, it) }
                ?: "Document"
            val fileUri = att.uri?.toString()

            com.mudasir.applytrack.ui.viewer.PdfViewerScreen(
                fileName = fileName,
                originalName = originalName,
                fileUri = fileUri,
                onNavigateBack = { previewDocumentState = null }
            )
        }
    }
}
