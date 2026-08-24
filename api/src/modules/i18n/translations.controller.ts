import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { baselineCatalog } from 'src/common/i18n/catalog';
import { isSupportedLocale, type Locale } from 'src/common/i18n/locales';
import { invalid } from 'src/common/errors/domain.exception';
import { UpsertTranslationDto } from './dto/translation.dto';
import { TranslationsService } from './translations.service';

/** Traduções da PLATAFORMA — sem escopo de tenant, por desenho. */
@ApiTags('i18n')
@Controller('i18n')
export class TranslationsController {
  constructor(private readonly translations: TranslationsService) {}

  /**
   * Overrides de um locale. PÚBLICO de propósito: é o texto da interface, que
   * qualquer visitante já veria renderizado, e o frontend precisa dele antes
   * de haver sessão. Não expõe nada além do que a tela mostra.
   */
  @Get('overrides')
  @Public()
  @ApiOperation({ summary: 'Traduções publicadas para um idioma.' })
  overrides(@Query('locale') locale: string) {
    if (!isSupportedLocale(locale)) {
      throw invalid('I18N_UNSUPPORTED_LOCALE', 'Idioma não suportado.', {
        locale,
      });
    }
    return { messages: this.translations.forLocale(locale) };
  }

  /**
   * Baseline do catálogo DA API, para o painel de tradução.
   *
   * O painel monta a lista de chaves a partir do baseline, e o do frontend ele
   * já tem em arquivo. O da API, não: esses arquivos vivem na imagem da API e
   * o `architecture:check` proíbe o frontend de importá-los. Servir por HTTP é
   * o que permite traduzir e-mail pelo painel em vez de por deploy.
   *
   * Só o superadmin: são as frases dos e-mails da plataforma inteira, não de
   * uma loja.
   */
  @Get('api-baseline')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Catálogo em arquivo da API, para o painel.' })
  apiBaseline(@Query('locale') locale: string) {
    if (!isSupportedLocale(locale)) {
      throw invalid('I18N_UNSUPPORTED_LOCALE', 'Idioma não suportado.', {
        locale,
      });
    }
    return { messages: baselineCatalog(locale) };
  }

  @Get('overrides/managed')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Overrides com metadados, para o painel.' })
  async managed(@Query('locale') locale: string) {
    if (!isSupportedLocale(locale)) {
      throw invalid('I18N_UNSUPPORTED_LOCALE', 'Idioma não suportado.', {
        locale,
      });
    }
    return { overrides: await this.translations.listStored(locale) };
  }

  @Put('overrides')
  @Roles('superadmin')
  @ApiBearerAuth()
  @HttpCode(204)
  @ApiOperation({ summary: 'Publica uma tradução.' })
  async upsert(
    @Body() dto: UpsertTranslationDto,
    @Req() request: Request & { user?: { sub?: string } },
  ): Promise<void> {
    await this.translations.upsert({
      ...dto,
      userId: request.user?.sub ?? '',
    });
  }

  @Delete('overrides/:locale/:key')
  @Roles('superadmin')
  @ApiBearerAuth()
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a tradução; o baseline volta a valer.' })
  async remove(
    @Param('locale') locale: Locale,
    @Param('key') key: string,
  ): Promise<void> {
    await this.translations.remove(locale, decodeURIComponent(key));
  }
}
