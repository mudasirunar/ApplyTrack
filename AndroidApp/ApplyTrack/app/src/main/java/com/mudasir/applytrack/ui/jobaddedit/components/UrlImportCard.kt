package com.mudasir.applytrack.ui.jobaddedit

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Link
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.mudasir.applytrack.ui.theme.AccentGreen
import com.mudasir.applytrack.ui.theme.ErrorRed
import com.mudasir.applytrack.ui.theme.LinkBlue
import com.mudasir.applytrack.ui.theme.WarningAmber

enum class UrlImportFeedbackType {
    SUCCESS,
    WARNING,
    ERROR
}

data class UrlImportFeedback(
    val type: UrlImportFeedbackType,
    val title: String,
    val message: String,
    val showAiIndicator: Boolean = false
)

@Composable
fun UrlImportCard(
    importUrl: String,
    onImportUrlChange: (String) -> Unit,
    isExtracting: Boolean,
    feedback: UrlImportFeedback?,
    onFetch: () -> Unit,
    modifier: Modifier = Modifier
) {
    val isDarkTheme = MaterialTheme.colorScheme.surface.luminance() < 0.5f

    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(16.dp),
        border = CardDefaults.outlinedCardBorder(),
        modifier = modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.Link,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(20.dp)
                )
                Text(
                    text = "Import from URL",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.surfaceVariant)

            Text(
                text = "Paste any job link to fill in the details automatically.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = importUrl,
                    onValueChange = onImportUrlChange,
                    placeholder = { Text("Paste job URL here...") },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("input_import_url"),
                    singleLine = true,
                    enabled = !isExtracting,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Uri,
                        imeAction = ImeAction.Go
                    ),
                    keyboardActions = KeyboardActions(
                        onGo = {
                            if (!isExtracting && importUrl.isNotBlank()) {
                                onFetch()
                            }
                        }
                    ),
                    shape = RoundedCornerShape(8.dp)
                )

                Button(
                    onClick = onFetch,
                    enabled = !isExtracting && importUrl.isNotBlank(),
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 0.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary
                    ),
                    modifier = Modifier
                        .height(52.dp)
                        .testTag("button_fetch_url")
                ) {
                    if (isExtracting) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.onPrimary
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "Fetching...",
                            fontWeight = FontWeight.SemiBold
                        )
                    } else {
                        Text(
                            text = "Fetch",
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }

            if (feedback != null) {
                val (bgColor, borderColor, titleColor) = when (feedback.type) {
                    UrlImportFeedbackType.SUCCESS -> Triple(
                        AccentGreen.copy(alpha = if (isDarkTheme) 0.16f else 0.10f),
                        AccentGreen.copy(alpha = 0.38f),
                        AccentGreen
                    )
                    UrlImportFeedbackType.WARNING -> Triple(
                        WarningAmber.copy(alpha = if (isDarkTheme) 0.16f else 0.12f),
                        WarningAmber.copy(alpha = 0.45f),
                        if (isDarkTheme) WarningAmber else WarningAmber.copy(red = 0.70f, green = 0.48f, blue = 0.0f)
                    )
                    UrlImportFeedbackType.ERROR -> Triple(
                        ErrorRed.copy(alpha = if (isDarkTheme) 0.16f else 0.10f),
                        ErrorRed.copy(alpha = 0.38f),
                        ErrorRed
                    )
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(bgColor)
                        .border(BorderStroke(1.dp, borderColor), RoundedCornerShape(8.dp))
                        .padding(horizontal = 12.dp, vertical = 10.dp)
                        .testTag("url_import_feedback"),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = feedback.title,
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = titleColor
                        )
                        if (feedback.showAiIndicator) {
                            Icon(
                                imageVector = Icons.Filled.AutoAwesome,
                                contentDescription = "Extracted with AI",
                                tint = LinkBlue,
                                modifier = Modifier.size(15.dp)
                            )
                        }
                    }
                    Text(
                        text = feedback.message,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }
        }
    }
}
