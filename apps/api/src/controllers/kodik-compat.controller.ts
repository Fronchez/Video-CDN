import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { KodikCompatService } from '../kodik-compat.service';

@ApiTags('Compat / Kodik')
@Controller('compat/kodik')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { ttl: 60_000, limit: 60 } })
export class KodikCompatController {
  constructor(private readonly kodikCompatService: KodikCompatService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Список категорий compat API. Требует token, иначе возвращает access_denied.' })
  categories() {
    return this.kodikCompatService.categories();
  }

  @Get('list')
  @ApiOperation({ summary: 'Каталог compat API. Требует token, иначе возвращает access_denied.' })
  @ApiQuery({ name: 'token', required: false, description: 'Публичный API ключ владельца каталога' })
  list(
    @Query('token') token?: string,
    @Query('title') title?: string,
    @Query('q') q?: string,
    @Query('search') search?: string,
    @Query('query') query?: string,
    @Query('category') category?: string,
    @Query('type') type?: string,
    @Query('types') types?: string,
    @Query('limit') limit?: string,
    @Query('per_page') perPage?: string,
    @Query('page') page?: string,
    @Query('year') year?: string,
    @Query('imdb_id') imdbId?: string,
    @Query('kinopoisk_id') kinopoiskId?: string,
    @Query('shikimori_id') shikimoriId?: string,
    @Query('worldart_id') worldArtId?: string,
    @Query('mdl_id') mdlId?: string,
  ) {
    return this.kodikCompatService.search({
      token,
      title,
      q,
      search,
      query,
      category,
      type,
      types,
      limit: limit ? Number(limit) : undefined,
      per_page: perPage ? Number(perPage) : undefined,
      page: page ? Number(page) : undefined,
      year: year ? Number(year) : undefined,
      imdb_id: imdbId,
      kinopoisk_id: kinopoiskId,
      shikimori_id: shikimoriId,
      worldart_id: worldArtId,
      mdl_id: mdlId,
    });
  }

  @Get('search')
  @ApiOperation({ summary: 'Поиск compat API. Требует token, иначе возвращает access_denied.' })
  @ApiQuery({ name: 'token', required: false, description: 'Публичный API ключ владельца каталога' })
  search(
    @Query('token') token?: string,
    @Query('title') title?: string,
    @Query('q') q?: string,
    @Query('search') search?: string,
    @Query('query') query?: string,
    @Query('category') category?: string,
    @Query('type') type?: string,
    @Query('types') types?: string,
    @Query('limit') limit?: string,
    @Query('per_page') perPage?: string,
    @Query('page') page?: string,
    @Query('year') year?: string,
    @Query('imdb_id') imdbId?: string,
    @Query('kinopoisk_id') kinopoiskId?: string,
    @Query('shikimori_id') shikimoriId?: string,
    @Query('worldart_id') worldArtId?: string,
    @Query('mdl_id') mdlId?: string,
  ) {
    return this.kodikCompatService.search({
      token,
      title,
      q,
      search,
      query,
      category,
      type,
      types,
      limit: limit ? Number(limit) : undefined,
      per_page: perPage ? Number(perPage) : undefined,
      page: page ? Number(page) : undefined,
      year: year ? Number(year) : undefined,
      imdb_id: imdbId,
      kinopoisk_id: kinopoiskId,
      shikimori_id: shikimoriId,
      worldart_id: worldArtId,
      mdl_id: mdlId,
    });
  }

  @Get('search-by-id')
  @ApiOperation({ summary: 'Поиск материала по slug/publicId/external ID. Требует token.' })
  searchById(
    @Query('token') token?: string,
    @Query('id') id?: string,
    @Query('slug') slug?: string,
    @Query('imdb_id') imdbId?: string,
    @Query('kinopoisk_id') kinopoiskId?: string,
    @Query('shikimori_id') shikimoriId?: string,
    @Query('worldart_id') worldArtId?: string,
    @Query('mdl_id') mdlId?: string,
  ) {
    return this.kodikCompatService.searchById({
      token,
      id,
      slug,
      imdb_id: imdbId,
      kinopoisk_id: kinopoiskId,
      shikimori_id: shikimoriId,
      worldart_id: worldArtId,
      mdl_id: mdlId,
    });
  }

  @Get('details/:id')
  @ApiOperation({ summary: 'Карточка материала compat API. Без token возвращает access_denied.' })
  details(@Param('id') id: string, @Query('token') token?: string) {
    return this.kodikCompatService.details(id, token);
  }

  @Get('players/:id')
  @ApiOperation({ summary: 'Player/iframe данные compat API. Без token возвращает access_denied.' })
  players(@Param('id') id: string, @Query('token') token?: string, @Query('site') site?: string) {
    return this.kodikCompatService.players(id, token, site);
  }

  @Get('player/:id')
  @ApiOperation({ summary: 'Альтернативный player endpoint compat API. Без token возвращает access_denied.' })
  player(@Param('id') id: string, @Query('token') token?: string, @Query('site') site?: string) {
    return this.kodikCompatService.player(id, token, site);
  }

  @Get('translations/:id')
  @ApiOperation({ summary: 'Озвучки/переводы материала. Без token возвращает access_denied.' })
  translations(@Param('id') id: string, @Query('token') token?: string) {
    return this.kodikCompatService.translations(id, token);
  }

  @Get('episodes/:id')
  @ApiOperation({ summary: 'Сезоны и серии материала. Без token возвращает access_denied.' })
  episodes(@Param('id') id: string, @Query('token') token?: string) {
    return this.kodikCompatService.episodes(id, token);
  }

  @Get('list/updates')
  @ApiOperation({ summary: 'Лента обновлений compat API. Требует token, иначе возвращает access_denied.' })
  updates(
    @Query('token') token?: string,
    @Query('type') type?: string,
    @Query('types') types?: string,
    @Query('limit') limit?: string,
    @Query('per_page') perPage?: string,
    @Query('page') page?: string,
  ) {
    return this.kodikCompatService.updates({
      token,
      type,
      types,
      limit: limit ? Number(limit) : undefined,
      per_page: perPage ? Number(perPage) : undefined,
      page: page ? Number(page) : undefined,
    });
  }
}
