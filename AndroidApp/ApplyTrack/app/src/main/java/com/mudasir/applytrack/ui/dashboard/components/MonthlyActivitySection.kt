package com.mudasir.applytrack.ui.dashboard

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import com.mudasir.applytrack.ui.DashboardAnalytics
import com.mudasir.applytrack.ui.dashboard.components.YearDropdown
import java.util.Calendar

@Composable
fun MonthlyActivitySection(
    analytics: DashboardAnalytics,
    year: String,
    onYearChange: (String) -> Unit,
    onMonthClick: (Int, String) -> Unit = { _, _ -> },
    modifier: Modifier = Modifier
) {
    val currentYear = remember { Calendar.getInstance().get(Calendar.YEAR) }
    val availableYears = remember(analytics.availableMonthlyYears, currentYear) {
        analytics.availableMonthlyYears.ifEmpty { listOf(currentYear) }
    }
    val selectedYearInt: Int? = if (year == "last") {
        null
    } else {
        year.toIntOrNull()?.takeIf { it in availableYears } ?: currentYear
    }
    val isEmpty = analytics.monthlyActivity.all { it.count == 0 }

    SectionCard(
        title = "Monthly Activity",
        action = {
            YearDropdown(
                selected = selectedYearInt,
                years = availableYears,
                onSelect = { picked -> onYearChange(picked?.toString() ?: "last") }
            )
        },
        modifier = modifier
    ) {
        if (isEmpty) {
            val emptyPeriod = if (selectedYearInt == null) "the last year" else selectedYearInt.toString()
            EmptyStateText("No application activity recorded in $emptyPeriod. Try adding or editing applications to see activity.")
        } else {
            BarChart(
                data = analytics.monthlyActivity,
                modifier = Modifier.fillMaxWidth(),
                onBarClick = { index ->
                    val item = analytics.monthlyActivity.getOrNull(index)
                    if (item != null) {
                        val clickedYear = if (item.year > 0) item.year.toString() else currentYear.toString()
                        onMonthClick(item.month, clickedYear)
                    }
                }
            )
        }
    }
}
