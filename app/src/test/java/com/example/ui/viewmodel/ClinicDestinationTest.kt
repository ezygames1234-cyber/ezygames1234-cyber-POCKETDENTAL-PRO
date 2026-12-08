package com.example.ui.viewmodel

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test

class ClinicDestinationTest {
    @Test
    fun registryContainsAllTwelveDestinationsInProductOrder() {
        assertEquals(
            listOf(
                "overview",
                "appointments",
                "patients",
                "dental-chart",
                "treatment-plans",
                "clinical-records",
                "billing",
                "laboratory",
                "inventory",
                "reports",
                "team",
                "settings"
            ),
            ClinicDestination.ordered.map { it.id }
        )
        assertEquals(12, ClinicDestination.ordered.size)
    }

    @Test
    fun everyDestinationHasNonBlankStableIdAndLabel() {
        ClinicDestination.ordered.forEach { destination ->
            assertNotNull(destination.id)
            assertNotNull(destination.label)
            assertEquals(true, destination.id.isNotBlank())
            assertEquals(true, destination.label.isNotBlank())
        }
        assertEquals(
            ClinicDestination.ordered.size,
            ClinicDestination.ordered.map { it.id }.toSet().size
        )
    }

    @Test
    fun unknownOrNullIdsFallBackToOverview() {
        assertEquals(ClinicDestination.OVERVIEW, ClinicDestination.fromId(null))
        assertEquals(ClinicDestination.OVERVIEW, ClinicDestination.fromId("retired-module"))
        assertEquals(ClinicDestination.DENTAL_CHART, ClinicDestination.fromId("dental-chart"))
    }
}
