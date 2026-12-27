package app.affine.pro.focus

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.TimeZone

class SameLocalTimeTest {

    private fun at(local: String, zone: String) =
        LocalDateTime.parse(local).atZone(ZoneId.of(zone)).toInstant().toEpochMilli()

    private fun check(local: String, from: String, to: String) = assertEquals(
        at(local, to),
        sameLocalTime(at(local, from), TimeZone.getTimeZone(from), TimeZone.getTimeZone(to)),
    )

    @Test
    fun keepsTheClockTimeInTheNewZone() {
        check("2027-01-15T09:00:00", "Asia/Kolkata", "Europe/London")
        check("2027-01-15T23:45:00", "Europe/London", "Pacific/Auckland")
        // Summer time in one zone only.
        check("2027-07-01T00:10:00", "America/New_York", "Asia/Tokyo")
    }
}
