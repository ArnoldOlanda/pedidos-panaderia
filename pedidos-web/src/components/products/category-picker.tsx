import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useCategories, useCreateCategory } from '../../hooks/use-categories';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface CategoryPickerProps {
  idPrefix: string;
  /** The category of the product, or `null` when it has none. */
  value: string | null;
  onChange: (value: string | null) => void;
}

/** The value of the option that asks for a new category. */
const NEW_CATEGORY = '__new__';
/** The value of the option that says "this product has no category". */
const NO_CATEGORY = '__none__';

/**
 * The category of a product, and the quick way of adding one.
 *
 * The catalog of the categories is a screen of its own, but the person who
 * publishes a product should not have to leave the form to group it: the
 * option "Crear categoría" opens a field right here, and the category that
 * is born there is the one the product gets.
 *
 * A product without a category is a normal product: "Sin categoría" is an
 * answer, not a mistake.
 */
export function CategoryPicker({
  idPrefix,
  value,
  onChange,
}: CategoryPickerProps) {
  const categoriesQuery = useCategories();
  const createCategory = useCreateCategory();

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const categories = categoriesQuery.data ?? [];

  const handleSelect = (selected: string) => {
    if (selected === NEW_CATEGORY) {
      setCreating(true);
      setNewName('');
      setError(null);
      return;
    }
    onChange(selected === NO_CATEGORY ? null : selected);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const trimmed = newName.trim();
    if (trimmed.length < 1 || trimmed.length > 80) {
      setError('El nombre debe tener entre 1 y 80 caracteres');
      return;
    }
    try {
      const created = await createCategory.mutateAsync({ name: trimmed });
      onChange(created.id);
      setCreating(false);
      setNewName('');
    } catch {
      // The message of the server (a name that is already taken, for
      // instance) arrives in the toast; here the field says that the
      // category could not be created.
      setError('No pudimos crear la categoría: el nombre puede estar repetido');
    }
  };

  return (
    <div className="space-y-1">
      <Label htmlFor={`${idPrefix}-category`}>Categoría</Label>
      <Select
        value={value ?? NO_CATEGORY}
        onValueChange={handleSelect}
        disabled={creating}
      >
        <SelectTrigger id={`${idPrefix}-category`} className="w-full">
          <SelectValue placeholder="Sin categoría" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_CATEGORY}>Sin categoría</SelectItem>
          {categories.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              {category.name}
            </SelectItem>
          ))}
          <SelectItem value={NEW_CATEGORY}>+ Crear categoría</SelectItem>
        </SelectContent>
      </Select>

      {creating && (
        <form onSubmit={handleCreate} className="space-y-2 pt-1">
          <Label htmlFor={`${idPrefix}-new-category`}>
            Nombre de la nueva categoría
          </Label>
          <div className="flex gap-2">
            <Input
              id={`${idPrefix}-new-category`}
              type="text"
              maxLength={80}
              placeholder="Panadería"
              autoFocus
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
            />
            <Button
              type="submit"
              variant="outline"
              disabled={createCategory.isPending}
            >
              <Plus aria-hidden="true" />
              {createCategory.isPending ? 'Creando…' : 'Crear'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setCreating(false);
                setNewName('');
                setError(null);
              }}
              disabled={createCategory.isPending}
            >
              Cancelar
            </Button>
          </div>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
