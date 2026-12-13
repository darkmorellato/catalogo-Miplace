// ============================================================
// types/product.d.ts
// Tipos relacionados a produtos (produtos.json / MiplaceProducts)
// Declarações globais (arquivo NÃO é módulo: sem import/export)
// ============================================================

interface ProductSpec {
  label: string;
  value: string;
}

interface ProductHighlight {
  title: string;
  text: string;
}

type ProductBrand = 'Realme' | 'Honor' | 'Motorola' | 'Redmi' | 'Poco' | 'iPhone' | 'Samsung' | 'Infinix' | 'Tecno';

type ProductCategory = 'Celular' | 'Tablet';

type ProductAvailability = 'available' | 'on-request';

interface Product {
  id: number;
  brand: ProductBrand;
  name: string;
  slug: string;
  image: string;
  category?: ProductCategory;
  priceValue?: number;
  availability?: ProductAvailability;
  description?: string;
  specs?: ProductSpec[];
  highlights?: ProductHighlight[];
  gallery?: string[];
  highlight?: boolean;
}
