-- CreateTable
CREATE TABLE "version_schema" (
    "id_version_schema" SERIAL NOT NULL,
    "libelle" TEXT NOT NULL,
    "cree_le" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "version_schema_pkey" PRIMARY KEY ("id_version_schema")
);
