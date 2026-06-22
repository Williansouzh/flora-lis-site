import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import { CustomersService } from './customers.service';

@ApiTags('customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  @Get('me')
  @Roles('customer')
  @ApiOperation({ summary: 'Perfil do cliente autenticado.' })
  async me(@CurrentUser() user: AuthenticatedUser) {
    const customer = await this.service.findById(user.sub);
    return { customer };
  }
}
