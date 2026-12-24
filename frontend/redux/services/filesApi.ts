import type { FileArea } from "@/data/files/files";
import { authApi } from "@/redux/services/authApi";

/*
 * File uploads (Modules 5, 9 and 15).
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 */
export const filesApi = authApi.injectEndpoints({
  endpoints: (builder) => ({
    /** Saves one file. Answers with the path to store in the product, purchase or expense. */
    uploadFile: builder.mutation<{ url: string }, { area: FileArea; file: File }>({
      query: ({ area, file }) => {
        const body = new FormData();
        body.append("file", file);
        return { url: `/files/${area}`, method: "POST", body };
      },
    }),

    /**
     * Loads a private file (receipt or supplier invoice) with the sign-in token and answers with a
     * temporary browser address. A mutation, so the file is never kept in the cache.
     */
    openFile: builder.mutation<string, string>({
      query: (path) => ({
        url: path,
        method: "GET",
        responseHandler: async (response) =>
          response.ok ? URL.createObjectURL(await response.blob()) : response.json(),
      }),
    }),
  }),
});

export const { useUploadFileMutation, useOpenFileMutation } = filesApi;