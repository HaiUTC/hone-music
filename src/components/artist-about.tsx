type Props = { name: string; image: string | null; bio: string | null };

/** Khối "About": ảnh nghệ sĩ làm nền, bio đè lên dưới gradient. */
export default function ArtistAbout({ name, image, bio }: Props) {
  if (!bio) return null;
  return (
    <section className="px-6 pt-6">
      <h2 className="mb-4 text-2xl font-bold">About</h2>
      <div
        className="relative flex h-[432px] items-end overflow-hidden rounded-lg bg-elevated bg-cover bg-center"
        style={image ? { backgroundImage: `url(${image})` } : undefined}
        role="img" aria-label={name}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <p className="relative line-clamp-3 max-w-[60ch] p-8 text-base">{bio}</p>
      </div>
    </section>
  );
}
