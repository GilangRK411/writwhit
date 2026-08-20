// Package rating — model.go defines the GORM model for the Rating entity. A
// rating is a (user, book, score) triple where score is an integer 1-5. The
// composite unique index on (user_id, book_id) ensures each user rates each
// book at most once (re-rating updates the existing row rather than inserting
// a new one).
//
// The denormalized rating_count + rating_sum columns on the Book model act
// as a hot-path read cache (avg = sum / count) so list endpoints show the
// average without N+1 queries.
package rating

import (
	"time"

	"github.com/google/uuid"
	"github.com/writwhit/backend/main/database"
	"gorm.io/gorm"
)

// MinScore and MaxScore bound the allowed rating value.
const (
	MinScore = 1
	MaxScore = 5
)

// Rating is the GORM model for the ratings table.
type Rating struct {
	ID        string         `gorm:"primaryKey;type:text" json:"id"`
	UserID    string         `gorm:"size:36;not null;uniqueIndex:idx_rating_user_book,priority:1;index" json:"user_id"`
	BookID    string         `gorm:"size:36;not null;uniqueIndex:idx_rating_user_book,priority:2;index" json:"book_id"`
	Score     int            `gorm:"not null" json:"score"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the ratings table name.
func (Rating) TableName() string { return "book_ratings" }

// BeforeCreate seeds the primary key when empty.
func (r *Rating) BeforeCreate(tx *gorm.DB) error {
	if r.ID == "" {
		r.ID = uuid.NewString()
	}
	return nil
}

// init registers the Rating model with the database package so AutoMigrate
// picks it up.
func init() {
	database.RegisterModels(&Rating{})
}
