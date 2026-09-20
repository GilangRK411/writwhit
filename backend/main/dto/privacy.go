// Package dto — privacy.go defines request/response DTOs for the user
// privacy-settings feature (2-tier visibility: public / private).
//
// The owner manages their settings via GET + PATCH /users/me/privacy. The
// settings are enforced elsewhere: user.Service.GetPublicProfile applies the
// field-level filter to UserProfileResponse, and userfollower.Service checks
// the list-level flags before returning follower/following lists.
package dto

// UserPrivacySettings is the response of GET /users/me/privacy and the
// return value of PATCH /users/me/privacy. Every field is a boolean where
// true = private (hidden from non-owner viewers), false = public.
type UserPrivacySettings struct {
	BirthDatePrivate bool `json:"birth_date_private"`
	LocationPrivate  bool `json:"location_private"`
	WebsitePrivate   bool `json:"website_private"`
	BioPrivate        bool `json:"bio_private"`
	DescriptionPrivate bool `json:"description_private"`
	FollowersCountPrivate bool `json:"followers_count_private"`
	FollowersListPrivate  bool `json:"followers_list_private"`
	FollowingCountPrivate bool `json:"following_count_private"`
	FollowingListPrivate  bool `json:"following_list_private"`
}

// UpdatePrivacySettingsRequest is the body of PATCH /users/me/privacy. All
// fields are pointers so omitted fields are not modified (partial update) —
// the same pattern as UpdateProfileRequest. A nil pointer means "leave this
// setting unchanged"; a non-nil pointer (true or false) sets the value.
type UpdatePrivacySettingsRequest struct {
	BirthDatePrivate *bool `json:"birth_date_private,omitempty"`
	LocationPrivate  *bool `json:"location_private,omitempty"`
	WebsitePrivate   *bool `json:"website_private,omitempty"`
	BioPrivate        *bool `json:"bio_private,omitempty"`
	DescriptionPrivate *bool `json:"description_private,omitempty"`
	FollowersCountPrivate *bool `json:"followers_count_private,omitempty"`
	FollowersListPrivate  *bool `json:"followers_list_private,omitempty"`
	FollowingCountPrivate *bool `json:"following_count_private,omitempty"`
	FollowingListPrivate  *bool `json:"following_list_private,omitempty"`
}
