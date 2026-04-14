import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;
}

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  password!: string;
}

export class ResetPasswordRequestDto {
  @IsEmail()
  email!: string;
}

export class ResetPasswordConfirmDto {
  @IsEmail()
  email!: string;

  @IsString()
  token!: string;

  @IsString()
  password!: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsBoolean()
  canUpload?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  storageLimitMb?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  bandwidthLimitMb?: number;

  @IsOptional()
  @IsIn(['ACTIVE', 'BLOCKED', 'BANNED', 'PENDING'])
  status?: 'ACTIVE' | 'BLOCKED' | 'BANNED' | 'PENDING';
}

export class UpdateSelfUserDto {
  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  name?: string;
}

export class CreateUserDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  username?: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roles?: string[];

  @IsOptional()
  @IsBoolean()
  canUpload?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  storageLimitMb?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  bandwidthLimitMb?: number;

  @IsOptional()
  @IsIn(['ACTIVE', 'BLOCKED', 'BANNED', 'PENDING'])
  status?: 'ACTIVE' | 'BLOCKED' | 'BANNED' | 'PENDING';
}

export class UpdateUserRoleDto {
  @IsArray()
  @IsString({ each: true })
  roles!: string[];
}

export class UpdateRolePermissionsDto {
  @IsArray()
  @IsString({ each: true })
  permissions!: string[];
}

export class UpdateUserPasswordDto {
  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class UpsertUserSettingsDto {
  @IsOptional()
  @IsString()
  copyCodeWidth?: string;

  @IsOptional()
  @IsString()
  copyCodeHeight?: string;

  @IsOptional()
  @IsString()
  singleLinkTemplate?: string;

  @IsOptional()
  @IsString()
  bulkLinkTemplate?: string;

  @IsOptional()
  @IsBoolean()
  playerTitleEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  playerViewsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  playerShareEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  playerKinopoiskEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  playerImdbEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  playerWorldArtEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  playerShikimoriEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  socialTitleEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  socialViewsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  socialShareEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  socialKinopoiskEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  socialImdbEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  socialWorldArtEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  socialShikimoriEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  socialGroupName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  socialGroupUrl?: string;

  @IsOptional()
  @IsString()
  socialImageUrl?: string;
}

export class CreateUserSiteDto {
  @IsString()
  @IsNotEmpty()
  domain!: string;
}

export class UpdateUserSiteDto {
  @IsOptional()
  @IsString()
  domain?: string;

  @IsOptional()
  @IsBoolean()
  copyOnlyLink?: boolean;

  @IsOptional()
  @IsBoolean()
  pageLinkEnabled?: boolean;

  @IsOptional()
  @IsString()
  playerPrimaryColor?: string;

  @IsOptional()
  @IsString()
  playerLogoText?: string;

  @IsOptional()
  @IsString()
  customCssUrl?: string;

  @IsOptional()
  @IsObject()
  playerOptionsJson?: Record<string, unknown>;
}

export class CreateCategoryDto {
  @IsString()
  name!: string;

  @IsString()
  slug!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  parentId?: string;
}

export class UpsertVideoDto {
  @IsOptional()
  @IsBoolean()
  isSeriesContainer?: boolean;

  @IsOptional()
  @IsString()
  parentSeriesId?: string;

  @IsString()
  title!: string;

  @IsString()
  slug!: string;

  @IsOptional()
  @IsString()
  episodeTitle?: string;

  @IsOptional()
  @IsString()
  dubbingLabel?: string;

  @IsOptional()
  @IsString()
  originalTitle?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  metadataPosterUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1888)
  releaseYear?: number;

  @IsOptional()
  @IsString()
  releaseStartText?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  seasonNumber?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  episodeNumber?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  dubbingOrder?: number;

  @IsOptional()
  @IsString()
  productionStatus?: string;

  @IsOptional()
  @IsString()
  ageRating?: string;

  @IsOptional()
  @IsString()
  ageRestriction?: string;

  @IsOptional()
  @IsString()
  contentType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedEpisodeCount?: number;

  @IsOptional()
  @IsString()
  kinopoiskId?: string;

  @IsOptional()
  @IsString()
  imdbId?: string;

  @IsOptional()
  @IsString()
  shikimoriId?: string;

  @IsOptional()
  @IsString()
  worldArtId?: string;

  @IsOptional()
  @IsString()
  mdlId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  countries?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  genres?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  actors?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  directors?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  writers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studios?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  producers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  operators?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  composers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  artists?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  editors?: string[];

  @IsIn(['PUBLIC', 'UNLISTED', 'PRIVATE', 'ROLE_RESTRICTED', 'PASSWORD_PROTECTED', 'DOMAIN_RESTRICTED'])
  accessLevel!: 'PUBLIC' | 'UNLISTED' | 'PRIVATE' | 'ROLE_RESTRICTED' | 'PASSWORD_PROTECTED' | 'DOMAIN_RESTRICTED';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categoryIds?: string[];
}

export class UpdateEmbedDto {
  @IsOptional()
  @IsBoolean()
  autoplay?: boolean;

  @IsOptional()
  @IsBoolean()
  muted?: boolean;

  @IsOptional()
  @IsBoolean()
  controls?: boolean;

  @IsOptional()
  @IsBoolean()
  loop?: boolean;

  @IsOptional()
  @IsBoolean()
  disableDownload?: boolean;

  @IsOptional()
  @IsString()
  primaryColor?: string;

  @IsOptional()
  @IsString()
  logoText?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedDomains?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  geoBlockedCountries?: string[];

  @IsOptional()
  @IsString()
  geoBlockedEpisodesText?: string;
}

export class UpdatePlatformSettingsDto {
  @IsOptional()
  @IsString()
  brandingName?: string;

  @IsOptional()
  @IsString()
  brandingPrimaryColor?: string;

  @IsOptional()
  @IsString()
  appDomain?: string;

  @IsOptional()
  @IsString()
  apiPublicUrl?: string;

  @IsOptional()
  @IsString()
  webPublicUrl?: string;

  @IsOptional()
  @IsString()
  playerPublicUrl?: string;

  @IsOptional()
  @IsString()
  kinopoiskApiKey?: string;

  @IsOptional()
  @IsString()
  kinopoiskApiUrl?: string;

  @IsOptional()
  @IsString()
  omdbApiKey?: string;

  @IsOptional()
  @IsString()
  omdbApiUrl?: string;

  @IsOptional()
  @IsString()
  mdlApiKey?: string;

  @IsOptional()
  @IsString()
  mdlApiUrl?: string;

  @IsOptional()
  @IsString()
  worldArtUrlTemplate?: string;

  @IsOptional()
  @IsString()
  shikimoriApiUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  defaultEmbedAllowedDomains?: string[];

  @IsOptional()
  @IsBoolean()
  defaultEmbedAutoplay?: boolean;

  @IsOptional()
  @IsBoolean()
  defaultEmbedMuted?: boolean;

  @IsOptional()
  @IsBoolean()
  defaultEmbedLoop?: boolean;

  @IsOptional()
  @IsBoolean()
  defaultEmbedDisableDownload?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(128)
  maxUploadMb?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  playerGeoBlockedCountries?: string[];

  @IsOptional()
  @IsString()
  playerGeoBlockMessage?: string;

  @IsOptional()
  @IsBoolean()
  prerollAdsEnabled?: boolean;

  @IsOptional()
  @IsString()
  prerollAdTitle?: string;

  @IsOptional()
  @IsString()
  prerollAdMediaUrl?: string;

  @IsOptional()
  @IsString()
  prerollAdClickUrl?: string;

  @IsOptional()
  @IsString()
  prerollAdCtaText?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(10)
  prerollSkipAfterSeconds?: number;

  @IsOptional()
  @IsBoolean()
  prerollSecondAdEnabled?: boolean;

  @IsOptional()
  @IsString()
  prerollSecondAdTitle?: string;

  @IsOptional()
  @IsString()
  prerollSecondAdMediaUrl?: string;

  @IsOptional()
  @IsString()
  prerollSecondAdClickUrl?: string;

  @IsOptional()
  @IsString()
  prerollSecondAdCtaText?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(10)
  prerollSecondSkipAfterSeconds?: number;
}

export class RecordPrerollEventDto {
  @IsString()
  publicId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2)
  adSlot!: number;

  @IsIn(['IMPRESSION', 'CLICK'])
  eventType!: 'IMPRESSION' | 'CLICK';

  @IsString()
  @IsNotEmpty()
  visitorKey!: string;

  @IsOptional()
  @IsString()
  site?: string;
}

export class CreateUploadSessionDto {
  @IsString()
  fileName!: string;

  @IsString()
  mimeType!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  sizeBytes!: number;

  @IsString()
  title!: string;

  @IsString()
  slug!: string;

  @IsOptional()
  @IsString()
  parentSeriesId?: string;

  @IsOptional()
  @IsString()
  episodeTitle?: string;

  @IsOptional()
  @IsString()
  dubbingLabel?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  seasonNumber?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  episodeNumber?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  dubbingOrder?: number;

  @IsOptional()
  @IsString()
  originalTitle?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  metadataPosterUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1888)
  releaseYear?: number;

  @IsOptional()
  @IsString()
  releaseStartText?: string;

  @IsOptional()
  @IsString()
  productionStatus?: string;

  @IsOptional()
  @IsString()
  ageRating?: string;

  @IsOptional()
  @IsString()
  ageRestriction?: string;

  @IsOptional()
  @IsString()
  contentType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedEpisodeCount?: number;

  @IsOptional()
  @IsString()
  kinopoiskId?: string;

  @IsOptional()
  @IsString()
  imdbId?: string;

  @IsOptional()
  @IsString()
  shikimoriId?: string;

  @IsOptional()
  @IsString()
  worldArtId?: string;

  @IsOptional()
  @IsString()
  mdlId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  countries?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  genres?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  actors?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  directors?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  writers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studios?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  producers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  operators?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  composers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  artists?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  editors?: string[];
}

export class CreateSeriesDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsNotEmpty()
  slug!: string;

  @IsOptional()
  @IsString()
  originalTitle?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  metadataPosterUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1888)
  releaseYear?: number;

  @IsOptional()
  @IsString()
  releaseStartText?: string;

  @IsOptional()
  @IsString()
  productionStatus?: string;

  @IsOptional()
  @IsString()
  ageRating?: string;

  @IsOptional()
  @IsString()
  ageRestriction?: string;

  @IsOptional()
  @IsString()
  contentType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedEpisodeCount?: number;

  @IsOptional()
  @IsString()
  kinopoiskId?: string;

  @IsOptional()
  @IsString()
  imdbId?: string;

  @IsOptional()
  @IsString()
  shikimoriId?: string;

  @IsOptional()
  @IsString()
  worldArtId?: string;

  @IsOptional()
  @IsString()
  mdlId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  countries?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  genres?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  actors?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  directors?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  writers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studios?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  producers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  operators?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  composers?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  artists?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  editors?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categoryIds?: string[];
}

export class ResolveVideoMetadataDto {
  @IsOptional()
  @IsString()
  titleQuery?: string;

  @IsOptional()
  @IsString()
  kinopoiskId?: string;

  @IsOptional()
  @IsString()
  imdbId?: string;

  @IsOptional()
  @IsString()
  shikimoriId?: string;

  @IsOptional()
  @IsString()
  worldArtId?: string;

  @IsOptional()
  @IsString()
  mdlId?: string;

  @IsOptional()
  @IsString()
  productionStatus?: string;

  @IsOptional()
  @IsString()
  ageRating?: string;

  @IsOptional()
  @IsString()
  ageRestriction?: string;

  @IsOptional()
  @IsString()
  contentType?: string;

  @IsOptional()
  @IsString()
  preferProvider?: string;
}

export class BulkImportItemDto {
  @IsIn(['movie', 'episode', 'series'])
  type!: 'movie' | 'episode' | 'series';

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  originalTitle?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1888)
  releaseYear?: number;

  @IsOptional()
  @IsString()
  releaseStartText?: string;

  @IsOptional()
  @IsString()
  contentType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedEpisodeCount?: number;

  @IsOptional()
  @IsString()
  sourcePath?: string;

  @IsOptional()
  @IsString()
  posterPath?: string;

  @IsOptional()
  @IsString()
  parentSeriesSlug?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  seasonNumber?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  episodeNumber?: number;

  @IsOptional()
  @IsString()
  episodeTitle?: string;

  @IsOptional()
  @IsString()
  dubbingLabel?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  dubbingOrder?: number;

  @IsOptional()
  @IsIn(['PUBLIC', 'UNLISTED', 'PRIVATE', 'ROLE_RESTRICTED', 'PASSWORD_PROTECTED', 'DOMAIN_RESTRICTED'])
  accessLevel?: 'PUBLIC' | 'UNLISTED' | 'PRIVATE' | 'ROLE_RESTRICTED' | 'PASSWORD_PROTECTED' | 'DOMAIN_RESTRICTED';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categorySlugs?: string[];

  @IsOptional()
  @IsString()
  kinopoiskId?: string;

  @IsOptional()
  @IsString()
  imdbId?: string;

  @IsOptional()
  @IsString()
  shikimoriId?: string;

  @IsOptional()
  @IsString()
  worldArtId?: string;

  @IsOptional()
  @IsString()
  mdlId?: string;

  @IsOptional()
  @IsArray()
  subtitles?: Array<{
    language: string;
    label?: string;
    format?: string;
    sourcePath: string;
  }>;
}

export class BulkImportRequestDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkImportItemDto)
  items!: BulkImportItemDto[];

  @IsOptional()
  @IsBoolean()
  autoResolveMetadata?: boolean;

  @IsOptional()
  @IsBoolean()
  publishAfterImport?: boolean;
}

export class WatchFolderImportDto {
  @IsOptional()
  @IsBoolean()
  autoResolveMetadata?: boolean;

  @IsOptional()
  @IsBoolean()
  moveImportedFiles?: boolean;

  @IsOptional()
  @IsBoolean()
  publishAfterImport?: boolean;

  @IsOptional()
  @IsString()
  importUserEmail?: string;
}
