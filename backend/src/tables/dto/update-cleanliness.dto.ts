import { IsIn } from 'class-validator';
import type { TableCleanliness } from '../table.entity.js';
export class UpdateCleanlinessDto {
  @IsIn(['propre','a_nettoyer','nettoyage_en_cours'])
  cleanliness: TableCleanliness;
}
