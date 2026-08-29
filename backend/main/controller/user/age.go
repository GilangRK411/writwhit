// Package user — age.go centralises the adult-age policy used by the
// adult_mode book gate. The rule lives in the user domain (it is a property
// of the viewer, not of the book) so both the book service's ViewerPolicy
// and the adult-content middleware resolve eligibility through it.
package user

import "time"

// AdultAge is the minimum age, in completed years, a viewer must have  reached to view adult-mode books.
const AdultAge = 18

// IsAdult reports whether the supplied birth date corresponds to a viewer
// who has reached AdultAge completed years as of now.
//
// Age is computed in full calendar years: the birthday must have already
// occurred in the current year for the viewer to count as a year older.
//
// A nil birth date is NEVER adult (fail-closed): viewers who have not told
// the platform their birth date are treated as under-age for adult content.
func IsAdult(birthDate *time.Time) bool {
	if birthDate == nil {
		return false
	}
	return AgeYears(birthDate) >= AdultAge
}

// AgeYears returns the age in completed calendar years for the supplied
// birth date, measured against the current time. A nil birth date
// returns -1 (unknown).
func AgeYears(birthDate *time.Time) int {
	if birthDate == nil {
		return -1
	}
	now := time.Now().UTC()
	b := birthDate.UTC()
	age := now.Year() - b.Year()
	// Subtract one year when this year's birthday has not happened yet.
	beforeBirthday := now.Month() < b.Month() ||
		(now.Month() == b.Month() && now.Day() < b.Day())
	if beforeBirthday {
		age--
	}
	// A birth date in the future yields a negative age — clamp so it can
	// never satisfy the adult threshold.
	if age < 0 {
		return 0
	}
	return age
}
