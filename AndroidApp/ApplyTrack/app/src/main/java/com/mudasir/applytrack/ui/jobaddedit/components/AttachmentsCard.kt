package com.mudasir.applytrack.ui.jobaddedit

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Image
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.mudasir.applytrack.utils.AttachmentHelper

@Composable
fun AttachmentsCard(
    resumeState: ScreenAttachment?,
    onPickResume: () -> Unit,
    onRemoveResume: () -> Unit,
    coverLetterState: ScreenAttachment?,
    onPickCoverLetter: () -> Unit,
    onRemoveCoverLetter: () -> Unit,
    additionalDocumentState: ScreenAttachment?,
    onPickAdditionalDoc: () -> Unit,
    onRemoveAdditionalDoc: () -> Unit,
    screenshotsList: List<ScreenAttachment>,
    onAddScreenshot: () -> Unit,
    onRemoveScreenshot: (Int) -> Unit,
    onViewResume: (() -> Unit)? = null,
    onViewCoverLetter: (() -> Unit)? = null,
    onViewAdditionalDoc: (() -> Unit)? = null,
    onViewScreenshot: ((Int) -> Unit)? = null,
    enabled: Boolean = true,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current

    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(16.dp),
        border = CardDefaults.outlinedCardBorder(),
        modifier = modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = "Documents & Attachments",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
                Text(
                    text = "(Max: 10MB each)",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
                )
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.surfaceVariant)

            AttachmentRow(
                label = "Resume / CV",
                attachment = resumeState,
                onPickFile = onPickResume,
                onRemove = onRemoveResume,
                onView = onViewResume,
                enabled = enabled
            )

            HorizontalDivider(color = MaterialTheme.colorScheme.surfaceVariant)

            AttachmentRow(
                label = "Cover Letter",
                attachment = coverLetterState,
                onPickFile = onPickCoverLetter,
                onRemove = onRemoveCoverLetter,
                onView = onViewCoverLetter,
                enabled = enabled
            )

            HorizontalDivider(color = MaterialTheme.colorScheme.surfaceVariant)

            AttachmentRow(
                label = "Additional Document",
                attachment = additionalDocumentState,
                onPickFile = onPickAdditionalDoc,
                onRemove = onRemoveAdditionalDoc,
                onView = onViewAdditionalDoc,
                enabled = enabled
            )

            HorizontalDivider(color = MaterialTheme.colorScheme.surfaceVariant)

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = "Screenshots / Additional Images",
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = "(Max: 10MB each)",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
                    )
                }
                Row(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    screenshotsList.forEachIndexed { index, item ->
                        Box(
                            modifier = Modifier
                                .size(80.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(8.dp))
                                .then(
                                    if (onViewScreenshot != null) {
                                        Modifier.clickable(enabled = enabled) { onViewScreenshot(index) }
                                    } else Modifier
                                )
                        ) {
                            if (item.attachment != null) {
                                val file = AttachmentHelper.getAttachmentFile(context, item.attachment.fileName)
                                AsyncImage(
                                    model = file,
                                    contentDescription = "Screenshot",
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxSize()
                                )
                            } else {
                                AsyncImage(
                                    model = item.uri,
                                    contentDescription = "Screenshot",
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxSize()
                                )
                            }

                            IconButton(
                                onClick = { onRemoveScreenshot(index) },
                                enabled = enabled,
                                modifier = Modifier
                                    .size(24.dp)
                                    .align(Alignment.TopEnd)
                                    .background(Color.Black.copy(alpha = 0.6f), CircleShape)
                                    .padding(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Delete,
                                    contentDescription = "Delete screenshot",
                                    tint = Color.White,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                    }
                    if (screenshotsList.size < 3) {
                        val dashedBorderColor = MaterialTheme.colorScheme.primary
                        Box(
                            modifier = Modifier
                                .size(80.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .alpha(if (enabled) 1f else 0.45f)
                                .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                                .clickable(enabled = enabled) { onAddScreenshot() }
                                .drawBehind {
                                    val strokeWidth = 1.5.dp.toPx()
                                    val dashLength = 3.dp.toPx()
                                    val gapLength = 3.dp.toPx()
                                    val cornerRadiusPx = 8.dp.toPx()
                                    val halfStroke = strokeWidth / 2
                                    drawRoundRect(
                                        color = dashedBorderColor,
                                        topLeft = androidx.compose.ui.geometry.Offset(halfStroke, halfStroke),
                                        size = androidx.compose.ui.geometry.Size(
                                            size.width - strokeWidth,
                                            size.height - strokeWidth
                                        ),
                                        cornerRadius = CornerRadius(cornerRadiusPx),
                                        style = Stroke(
                                            width = strokeWidth,
                                            pathEffect = PathEffect.dashPathEffect(
                                                floatArrayOf(dashLength, gapLength),
                                                0f
                                            )
                                        )
                                    )
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Image,
                                    contentDescription = "Add Screenshot",
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(24.dp)
                                )
                                Text(
                                    text = "Add (${screenshotsList.size}/3)",
                                    style = MaterialTheme.typography.bodySmall,
                                    fontSize = 10.sp,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
